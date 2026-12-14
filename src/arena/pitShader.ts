import * as THREE from 'three';

/**
 * The inside of every pit that is not plain water, in one shader.
 *
 * The tray floor is ONE plane with no hole in it (the hole exists only in
 * the physics), so a pit cannot be drawn by modelling a shaft and looking
 * into it. Each pit is instead a flat square lying exactly over the hole,
 * and this shader works out, for every pixel, what a ray from the camera
 * would hit if the hole were real: the far wall, a side wall, or the
 * bottom. It is the same trick as an "interior mapping" window in a city
 * game. It costs one draw call, it follows the camera's tilt, and it is
 * why the hatch looks like a hatch and the chasm like a drop rather than
 * a painted square.
 *
 * MODE picks what the walls and the bottom are made of. The liquids (lava,
 * mud, chocolate) use the same machinery with a very shallow shaft, so the
 * surface sits a hand's width below the floor with a lip round it, which
 * is what makes it read as a pool rather than a sticker.
 *
 * Time comes from the shared water clock (water.tsx / waterClock.tsx): a
 * pit material puts itself in LIVE like any pond does, and a scene with
 * no clock (the arena preview) simply holds still.
 */

export const PIT_MODES = {
  stars: 1,
  chasm: 2,
  skyGap: 3,
  crater: 4,
  lava: 5,
  quicksand: 6,
  mud: 7,
  chocolate: 8,
  whirlpool: 9,
  ice: 10,
  skylight: 11,
  cargo: 12,
  toyBox: 13,
  // Dino Valley's tar pit, 20 Oct 2026.
  tar: 14,
  // The Sun Temple's well, season 2 of the pass, 21 Oct 2026.
  well: 15,
  // Dragon's Peak's treasure hole, Shield & Scale, 13 Dec 2026.
  coins: 16,
  // Kite Hill's rabbit hole, Wind & Wings, 13 Dec 2026.
  burrow: 17,
  // The Big Top's trap door, Big Top & Boardwalk, 13 Dec 2026.
  trapDoor: 18,
  // The Treehouse's hatch, coin shop, 14 Dec 2026.
  treeHatch: 19,
  // The Speedway's pothole, coin shop, 14 Dec 2026.
  pothole: 20,
  // Mini Golf's cup, coin shop, 14 Dec 2026.
  golfCup: 21,
  // The Bakery's mixing bowl, coin shop, 14 Dec 2026. (22 is spoken for.)
  batter: 23,
  // The Train Station's track bed, coin shop, 14 Dec 2026.
  trackBed: 24,
  // The Skate Park's mini bowl, coin shop, 14 Dec 2026.
  miniBowl: 25,
  // The Bowling Alley's ball return, coin shop, 14 Dec 2026.
  ballReturn: 26,
  // The Arcade's token chute, coin shop, 14 Dec 2026.
  tokenChute: 27,
  // The Ice Rink's hole in the ice, coin shop, 14 Dec 2026. (28 is spoken for.)
  iceCut: 29,
  // The Construction Site's dig, coin shop, 14 Dec 2026. (30 is spoken for.)
  dig: 31,
} as const;

export type PitMode = keyof typeof PIT_MODES;

const VERTEX = `
  varying vec3 vWorld;
  varying vec3 vCenter;
  void main() {
    vec4 w = modelMatrix * vec4(position, 1.0);
    vWorld = w.xyz;
    vCenter = (modelMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
    gl_Position = projectionMatrix * viewMatrix * w;
  }
`;

const FRAGMENT = `
  uniform float uTime;
  uniform vec3 uA;
  uniform vec3 uB;
  uniform vec3 uC;
  uniform float uDepth;
  uniform float uHalf;
  varying vec3 vWorld;
  varying vec3 vCenter;

  // Palette constants below are written as sRGB, like every hex colour
  // in the project, and brought into the working (linear) space here.
  vec3 srgb(vec3 c) { return pow(c, vec3(2.2)); }

  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  vec2 hash2(vec2 p) {
    p = vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)));
    return fract(sin(p) * 43758.5453);
  }
  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
               mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
  }
  float fbm(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    for (int i = 0; i < 4; i++) { v += a * noise(p); p = p * 2.03 + 17.1; a *= 0.5; }
    return v;
  }
  // x: distance to the nearest cell edge (thin lines = cracks, plate
  // seams); y: a stable random number for the cell this point is in.
  vec2 cells(vec2 p, float t) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    float d1 = 8.0;
    float d2 = 8.0;
    vec2 id = vec2(0.0);
    for (int y = -1; y <= 1; y++) {
      for (int x = -1; x <= 1; x++) {
        vec2 g = vec2(float(x), float(y));
        vec2 o = hash2(i + g);
        o = 0.5 + 0.3 * sin(t + 6.2831 * o);
        vec2 r = g + o - f;
        float d = dot(r, r);
        if (d < d1) { d2 = d1; d1 = d; id = i + g; } else if (d < d2) { d2 = d; }
      }
    }
    return vec2(sqrt(d2) - sqrt(d1), hash(id));
  }

  // ---- Liquids: the surface at the bottom of a shallow lip ----------
  vec3 liquid(vec2 q, float t) {
    float r = length(q);
    float a = atan(q.y, q.x);
  #if MODE == 5
    // Lava: drifting crust plates with glowing seams, and the odd bubble.
    vec2 c = cells(q * 1.9 + vec2(t * 0.05, t * 0.03), t * 0.2);
    float n = fbm(q * 1.4 + vec2(t * 0.07, -t * 0.05));
    // Molten orange, white-yellow only right in the seams between plates.
    vec3 hot = mix(uA * 0.85, uA, n);
    hot = mix(hot, uC, smoothstep(0.07, 0.0, c.x));
    float crust = smoothstep(0.06, 0.2, c.x) * step(0.35, c.y);
    vec3 col = mix(hot, mix(srgb(vec3(0.16, 0.06, 0.05)), srgb(vec3(0.34, 0.12, 0.07)), n), crust * 0.92);
    vec2 bq = q * 2.2;
    vec2 bc = floor(bq);
    float ph = fract(t * 0.35 + hash(bc) * 7.0);
    float bd = length(fract(bq) - 0.5 - 0.2 * (hash2(bc) - 0.5));
    float bubble = smoothstep(0.03, 0.0, abs(bd - ph * 0.22)) * (1.0 - ph) * step(0.55, hash(bc + 3.1));
    return col + uC * bubble * 0.9;
  #elif MODE == 6
    // Quicksand: a slow swirl drawing down into a darker middle.
    float s = sin(a * 3.0 + r * 9.0 - t * 0.9 + fbm(q * 2.5) * 2.0);
    vec3 col = mix(uA * 0.62, uA * 1.12, smoothstep(-0.7, 0.7, s));
    col = mix(col, uB, (1.0 - smoothstep(0.0, 0.7, r)) * 0.7);
    col *= 0.9 + 0.2 * hash(floor(q * 60.0));
    return col;
  #elif MODE == 7
    // Mud: lumpy, wet, with highlights that slide about and slow bubbles.
    float n = fbm(q * 2.4 + vec2(t * 0.03, 0.0));
    vec3 col = mix(uB, uA, smoothstep(0.25, 0.75, n));
    // Wet highlights as soft blobs, not lines (lines read as cracks).
    float gloss = smoothstep(0.62, 0.8, noise(q * 2.2 + vec2(t * 0.06, t * 0.04)));
    col += srgb(vec3(0.85, 0.78, 0.66)) * gloss * 0.12;
    vec2 bq = q * 1.8;
    vec2 bc = floor(bq);
    float ph = fract(t * 0.25 + hash(bc) * 5.0);
    float bd = length(fract(bq) - 0.5);
    col += uA * 0.35 * smoothstep(0.03, 0.0, abs(bd - ph * 0.25)) * (1.0 - ph) * step(0.6, hash(bc + 1.7));
    return col;
  #elif MODE == 8
    // Chocolate: a glossy stirred swirl, with the cream highlight that
    // makes it look melted rather than painted.
    float s = sin(a * 2.0 + r * 6.5 - t * 0.7 + fbm(q * 1.5 + t * 0.05) * 1.6);
    vec3 col = mix(uB, uA, smoothstep(-0.6, 0.9, s));
    float sheen = smoothstep(0.82, 0.98, s) * (0.6 + 0.4 * noise(q * 3.0));
    col = mix(col, uC, sheen * 0.55);
    return col;
  #elif MODE == 9
    // Whirlpool: spiral arms of foam winding into a dark eye.
    float s = sin(a * 3.0 - log(r + 0.04) * 4.5 + t * 2.2 + noise(q * 4.0) * 0.8);
    vec3 col = mix(uB, uA, smoothstep(0.05, 0.95, r));
    float foam = smoothstep(0.55, 0.95, s) * smoothstep(0.05, 0.35, r);
    col = mix(col, uC, foam * 0.75);
    col *= 0.35 + 0.65 * smoothstep(0.0, 0.32, r);
    return col;
  #elif MODE == 14
    // Tar: thick, glossy and nearly black, the sky's sheen sliding across
    // it, and big slow bubbles that swell up as domes and pop.
    float n = fbm(q * 1.6 + vec2(t * 0.02, 0.0));
    vec3 col = mix(uB, uA, smoothstep(0.3, 0.8, n));
    float streak = smoothstep(0.35, 0.0, abs(q.x * 0.6 + q.y - 0.25 + 0.12 * sin(t * 0.3)));
    col += uC * streak * 0.3;
    vec2 bq = q * 1.4;
    vec2 bc = floor(bq);
    vec2 f = fract(bq) - 0.5 - 0.2 * (hash2(bc) - 0.5);
    float ph = fract(t * 0.18 + hash(bc) * 5.0);
    float rad = ph * 0.3;
    float live = step(0.45, hash(bc + 2.3)) * (1.0 - smoothstep(0.86, 1.0, ph));
    float dome = smoothstep(rad, rad - 0.03, length(f)) * live;
    col = mix(col, uA * 1.5, dome * 0.45);
    float glint = smoothstep(rad * 0.45, 0.0, length(f + vec2(rad * 0.35, -rad * 0.35))) * dome;
    col += uC * glint * 0.7;
    // The ring a popped bubble leaves.
    float popped = step(0.86, ph) * step(0.45, hash(bc + 2.3));
    col += uC * 0.25 * popped * smoothstep(0.03, 0.0, abs(length(f) - 0.3 - (ph - 0.86) * 0.6)) * (1.0 - ph) * 7.0;
    return col;
  #else
    // Ice: pale and cracked, with deeper blue where it is thick.
    vec2 c = cells(q * 1.7, 0.0);
    vec2 c2 = cells(q * 4.1 + 3.0, 0.0);
    float n = fbm(q * 1.2);
    vec3 col = mix(uB, uA, 0.55 + 0.45 * smoothstep(0.3, 0.7, n));
    col = mix(col, uC, smoothstep(0.035, 0.0, c.x) * 0.9);
    col = mix(col, uC, smoothstep(0.02, 0.0, c2.x) * 0.45);
    float shine = smoothstep(0.4, 0.0, abs(q.x + q.y * 0.8 - 0.3)) * 0.18;
    return col + uC * shine;
  #endif
  }

  // ---- Walls --------------------------------------------------------
  vec3 wallColor(float u, float y, float d, vec2 n) {
  #if MODE == 1
    // Hull plating, ribbed, with a lit strip just under the rim.
    vec3 metal = mix(srgb(vec3(0.17, 0.19, 0.25)), srgb(vec3(0.32, 0.35, 0.42)), noise(vec2(u * 3.0, y * 9.0)));
    metal *= 1.0 - 0.5 * step(0.9, fract(u * 2.5));
    vec3 col = metal * (1.0 - 0.7 * d);
    col += uC * smoothstep(0.03, 0.0, abs(y + 0.1)) * 1.1;
    return col;
  #elif MODE == 2
    // Rock, dark at the lip, lit violet from far below.
    // Rock that disappears into violet haze the deeper it goes, so
    // there is no visible floor: the glow simply thickens.
    float k = fbm(vec2(u * 3.0, y * 2.0));
    vec3 rock = uB * 0.75 * (0.55 + 0.9 * k);
    return mix(rock, uC * 0.22, smoothstep(0.05, 0.95, d));
  #elif MODE == 3
    // The cloud the gap is cut through: soft, bright, blue in the folds.
    float k = fbm(vec2(u * 2.5, y * 5.0));
    return mix(uB * 1.4, uA, 0.55 + 0.45 * k) * (1.0 - 0.25 * d);
  #elif MODE == 4
    // A sloping crater wall in low sun: one side lit, one in shadow.
    vec3 N = normalize(vec3(n.x, 0.8, n.y));
    float lam = max(dot(N, normalize(vec3(0.4, 0.75, 0.55))), 0.0);
    float n2 = fbm(vec2(u * 4.0, y * 6.0));
    return uA * (0.12 + 1.0 * lam * lam) * (0.8 + 0.35 * n2) * (1.0 - 0.35 * d);
  #elif MODE == 11
    // Plaster walls of the room below, lit warm from beneath.
    vec3 col = uA * (0.5 + 0.7 * d);
    col *= 1.0 - 0.25 * step(0.92, fract(u * 1.6));
    return col;
  #elif MODE == 12
    // Ship's planking, getting darker as it goes down.
    float plank = floor(y * 9.0);
    vec3 col = uA * (0.75 + 0.35 * hash(vec2(plank, n.x + n.y * 3.0)));
    col *= 1.0 - 0.6 * smoothstep(0.88, 1.0, fract(y * 9.0));
    col *= 0.85 + 0.15 * noise(vec2(u * 12.0, plank));
    return col * (1.0 - 0.65 * d);
  #elif MODE == 13
    // Painted toy-box boards.
    vec3 col = uA * (0.9 + 0.1 * noise(vec2(u * 8.0, y * 30.0)));
    col *= 1.0 - 0.3 * step(0.93, fract(u * 2.0));
    return col * (1.0 - 0.45 * d);
  #elif MODE == 15
    // The well's shaft: courses of cut sandstone, lit warm from above,
    // going dark toward the water.
    float course = floor(y * 5.0);
    vec3 col = uB * (0.8 + 0.3 * hash(vec2(course, floor(u * 2.2 + 0.5 * mod(course, 2.0)))));
    col *= 1.0 - 0.45 * smoothstep(0.9, 1.0, fract(y * 5.0));
    col *= 1.0 - 0.35 * smoothstep(0.93, 1.0, fract(u * 2.2 + 0.5 * mod(course, 2.0)));
    col *= 0.85 + 0.15 * noise(vec2(u * 9.0, y * 12.0));
    return col * (1.0 - 0.65 * d) + uC * 0.05 * (1.0 - d);
  #elif MODE == 16
    // The treasure hole's shaft: rough rock in beds, lit warm near the
    // lip and going dark, the gold's own light coming up it from below.
    float bed = floor(y * 4.0 + 0.6 * noise(vec2(u * 2.0, 3.0)));
    float k = fbm(vec2(u * 3.5 + bed * 7.0, y * 6.0));
    vec3 col = uB * (0.6 + 0.6 * k);
    col *= 1.0 - 0.4 * smoothstep(0.86, 1.0, fract(y * 4.0 + 0.6 * noise(vec2(u * 2.0, 3.0))));
    return col * (1.05 - 0.6 * d) + uA * 0.22 * smoothstep(0.35, 1.0, d);
  #elif MODE == 17
    // The burrow's sides: crumbly earth going dark, small stones in it,
    // pale roots hanging down from the turf, and the grass at the lip.
    float k = fbm(vec2(u * 5.0, y * 7.0));
    vec3 col = uA * (0.6 + 0.6 * k);
    col = mix(col, uA * 1.4, smoothstep(0.74, 0.8, noise(vec2(u * 11.0, y * 13.0 + 3.0))) * 0.6);
    float strand = floor(u * 2.6);
    float root = smoothstep(0.045, 0.01, abs(fract(u * 2.6 + 0.25 * noise(vec2(y * 5.0, strand))) - 0.5))
               * smoothstep(0.35 + 0.5 * hash(vec2(strand, 2.0)), 0.1, d) * step(0.35, hash(vec2(strand, 5.0)));
    col = mix(col, srgb(vec3(0.84, 0.76, 0.6)), root * 0.75);
    col = mix(col, srgb(vec3(0.36, 0.62, 0.27)) * (0.8 + 0.4 * k), smoothstep(0.11, 0.03, d));
    return col * (1.05 - 0.6 * d);
  #elif MODE == 18
    // Under the ring: dark boarding, and on the two side walls the
    // leaves of the trap door hanging open from their hinges, the
    // sawdust-coloured planks of the ring floor with two iron straps
    // across them and a ring to pull them up by.
    float board = floor(u * 4.0);
    vec3 col = uB * (1.5 + 0.5 * hash(vec2(board, n.x * 3.0 + n.y)));
    col *= 1.0 - 0.4 * smoothstep(0.92, 1.0, fract(u * 4.0));
    col *= 1.0 - 0.55 * d;
    float leaf = abs(n.x) * step(d, 0.74);
    float plank = floor(u * 3.0 + 0.5);
    vec3 wood = srgb(vec3(0.78, 0.64, 0.42)) * (0.86 + 0.2 * hash(vec2(plank, 4.0)));
    wood *= 1.0 - 0.45 * smoothstep(0.9, 1.0, fract(u * 3.0 + 0.5));
    float strap = smoothstep(0.035, 0.02, abs(d - 0.16)) + smoothstep(0.035, 0.02, abs(d - 0.58));
    wood = mix(wood, srgb(vec3(0.2, 0.19, 0.26)), clamp(strap, 0.0, 1.0));
    float pull = abs(length(vec2(u, (d - 0.37) * uDepth)) - 0.09);
    wood = mix(wood, uC, smoothstep(0.03, 0.015, pull));
    wood *= 1.0 - 0.5 * smoothstep(0.66, 0.74, d);
    return mix(col, wood * (1.0 - 0.3 * d), leaf);
  #elif MODE == 19
    // Under the deck: dark boarding going darker. On the far side the
    // rope ladder hangs down it, two hemp ropes and a wooden rung every
    // hand; on the two side walls the leaves of the hatch hang open
    // from their hinges, honey planks with a batten across top and
    // bottom and a rope pull.
    float board = floor(u * 4.0);
    vec3 col = srgb(vec3(0.36, 0.25, 0.16)) * (0.8 + 0.4 * hash(vec2(board, n.x * 3.0 + n.y)));
    col *= 1.0 - 0.45 * smoothstep(0.92, 1.0, fract(u * 4.0));
    col *= 1.0 - 0.6 * d;
    float lad = abs(n.y);
    float ropes = smoothstep(0.045, 0.025, abs(abs(u) - 0.3));
    float lay = 0.82 + 0.18 * sin(y * 70.0 + u * 30.0);
    float rungAt = abs(fract(-y / 0.25 + 0.5) - 0.5) * 0.25;
    float rung = smoothstep(0.04, 0.022, rungAt) * step(abs(u), 0.33);
    vec3 ladder = mix(srgb(vec3(0.72, 0.53, 0.3)), uC * lay, ropes);
    // The ladder's shadow on the boards behind it.
    col *= 1.0 - 0.3 * lad * max(smoothstep(0.1, 0.04, abs(abs(u - 0.04) - 0.3)), smoothstep(0.07, 0.03, abs(fract(-(y - 0.03) / 0.25 + 0.5) - 0.5) * 0.25) * step(abs(u - 0.04), 0.33));
    col = mix(col, ladder * (1.0 - 0.4 * d), lad * max(ropes, rung));
    float leaf = abs(n.x) * step(d, 0.62);
    float plank = floor(u * 3.0 + 0.5);
    vec3 wood = srgb(vec3(0.69, 0.5, 0.27)) * (0.86 + 0.2 * hash(vec2(plank, 4.0)));
    wood *= 1.0 - 0.45 * smoothstep(0.9, 1.0, fract(u * 3.0 + 0.5));
    float strap = smoothstep(0.045, 0.03, abs(d - 0.1)) + smoothstep(0.045, 0.03, abs(d - 0.52));
    wood = mix(wood, srgb(vec3(0.42, 0.29, 0.17)), clamp(strap, 0.0, 1.0));
    float pull = abs(length(vec2(u, (d - 0.31) * uDepth)) - 0.09);
    wood = mix(wood, uC, smoothstep(0.03, 0.015, pull));
    wood *= 1.0 - 0.5 * smoothstep(0.55, 0.62, d);
    return mix(col, wood * (1.0 - 0.3 * d), leaf);
  #elif MODE == 20
    // The pothole's sides, a road dug up: the broken edge of the tarmac
    // on top with a pale lip, a bed of sand and stones under it, and
    // plain earth below that, going dark.
    float rag = 0.2 + 0.09 * noise(vec2(u * 7.0, 2.0)) + 0.05 * noise(vec2(u * 19.0, 7.0));
    vec3 earth = uA * (0.55 + 0.6 * fbm(vec2(u * 5.0, y * 9.0)));
    vec2 st = cells(vec2(u * 9.0, y * 13.0), 0.0);
    vec3 bed = mix(uA * 1.3, srgb(vec3(0.72, 0.66, 0.55)) * (0.8 + 0.3 * st.y), step(0.6, st.y) * smoothstep(0.08, 0.2, st.x));
    vec3 col = mix(bed, earth, smoothstep(rag + 0.12, rag + 0.42, d));
    col *= 1.0 - 0.4 * smoothstep(rag + 0.12, rag, d);
    vec3 crust = uB * (0.95 + 0.3 * noise(vec2(u * 14.0, y * 30.0)));
    crust = mix(crust, uB * 2.1, smoothstep(0.06, 0.0, d));
    col = mix(col, crust, smoothstep(rag + 0.012, rag - 0.012, d));
    return col * (1.05 - 0.5 * d);
  #elif MODE == 21
    // The edge of the golf hole's dish: the cut edge of the felt, a
    // cream line along the top of it.
    vec3 col = uA * (0.78 - 0.3 * d) * (0.92 + 0.16 * noise(vec2(u * 30.0, y * 60.0)));
    return mix(col, uC * 0.92, smoothstep(0.3, 0.12, d));
  #elif MODE == 23
    // The side of the cut in the counter round the mixing bowl: the
    // wood's end grain, darker going down.
    return uB * (0.8 - 0.4 * d) * (0.9 + 0.2 * noise(vec2(u * 14.0, y * 50.0)));
  #elif MODE == 24
    // The sides of the sunken track bed: the platform's own edge, slate
    // blue brick in courses, a pale stone coping along the top of it.
    float row = floor(d * 5.0);
    float bu = u * 3.4 + 0.5 * mod(row, 2.0);
    vec2 bf = vec2(fract(bu), fract(d * 5.0));
    float mortar = max(smoothstep(0.07, 0.02, min(bf.x, 1.0 - bf.x)), smoothstep(0.14, 0.05, min(bf.y, 1.0 - bf.y)));
    vec3 col = uB * (0.8 + 0.45 * hash(vec2(floor(bu), row))) * (0.92 + 0.16 * noise(vec2(u * 30.0, y * 30.0)));
    col = mix(col, uB * 0.42, mortar);
    vec3 coping = srgb(vec3(0.89, 0.85, 0.74)) * (0.9 + 0.1 * noise(vec2(u * 9.0, 3.0)));
    coping *= 1.0 - 0.3 * smoothstep(0.04, 0.02, abs(fract(u * 1.5 + 0.25) - 0.5));
    col = mix(col, coping, smoothstep(0.17, 0.14, d));
    col *= 1.0 - 0.35 * smoothstep(0.14, 0.17, d) * smoothstep(0.26, 0.17, d);
    return col * (1.08 - 0.5 * d);
  #elif MODE == 25
    // The edge of the slab round the mini bowl: the saw-cut side of the
    // floor's own concrete, a hand deep.
    return uB * (0.9 - 0.4 * d) * (0.92 + 0.16 * noise(vec2(u * 16.0, y * 50.0)));
  #elif MODE == 26
    // The sides of the ball return's shaft: ribbed rubber, a strip of
    // chrome along the top of it. In the far side is the round mouth of
    // the tunnel the track goes in under, a chrome rim round it.
    float rib = 0.88 + 0.12 * smoothstep(0.3, 0.5, abs(fract(u * 9.0) - 0.5) * 2.0);
    vec3 col = uB * (1.05 - 0.45 * d) * rib;
    col = mix(col, uC * (0.78 + 0.22 * noise(vec2(u * 20.0, 1.0))), smoothstep(0.1, 0.075, d));
    col *= 1.0 - 0.35 * smoothstep(0.075, 0.1, d) * smoothstep(0.22, 0.1, d);
    if (n.y > 0.5) {
      float up = 1.0 - d;
      float arch = 0.8 * sqrt(max(1.0 - u * u / 0.44, 0.0));
      float inside = smoothstep(0.02, -0.02, up - arch) * step(abs(u), 0.663);
      col = mix(col, uC * 0.92, smoothstep(0.13, 0.09, abs(up - arch)) * step(abs(u), 0.72) * step(up, 0.93));
      col = mix(col, vec3(0.006, 0.005, 0.01), inside);
    }
    return col;
  #elif MODE == 31
    // The sides of the Construction Site's dig: shored. Upright boards
    // edge to edge, no two quite the same brown, a gap of dark between
    // each and the next; two walers along them, each with its shadow
    // under it and a bolt in every board; and the boards stained dark
    // at the bottom where they stand in the wet. Against the far side
    // stands a ladder, two pale rails and its rungs, with its shadow on
    // the boards beside it.
    float bu = u * 4.6 + 0.37;
    float bid = floor(bu);
    float bf = fract(bu);
    vec3 col = uC * (0.62 + 0.3 * hash(vec2(bid, 5.0 + n.x * 3.0 + n.y * 7.0)));
    col *= 0.86 + 0.22 * noise(vec2(u * 34.0, y * 5.0 + bid * 3.0));
    col *= 1.0 - 0.6 * smoothstep(0.09, 0.02, min(bf, 1.0 - bf));
    float w1 = abs(d - 0.2);
    float w2 = abs(d - 0.64);
    float wd = min(w1, w2);
    col *= 1.0 - 0.4 * smoothstep(0.045, 0.1, d - 0.2) * smoothstep(0.17, 0.1, d - 0.2);
    col *= 1.0 - 0.4 * smoothstep(0.045, 0.1, d - 0.64) * smoothstep(0.17, 0.1, d - 0.64);
    vec3 waler = uC * (0.98 + 0.2 * noise(vec2(u * 7.0, d * 60.0))) * (wd < 0.02 ? 1.12 : 1.0);
    waler = mix(waler, srgb(vec3(0.3, 0.32, 0.34)), smoothstep(0.1, 0.06, length(vec2(bf - 0.5, wd * 9.0))));
    col = mix(col, waler, smoothstep(0.055, 0.045, wd));
    col *= 1.12 - 0.5 * d;
    col = mix(col, uB * 0.5, smoothstep(0.8, 1.0, d) * 0.7);
    if (n.y > 0.5) {
      float lu = u - 0.36;
      float rail = smoothstep(0.03, 0.02, abs(abs(lu) - 0.13));
      float rung = smoothstep(0.022, 0.012, abs(fract(y * 5.6 + 0.3) - 0.5) * 0.178) * step(abs(lu), 0.13);
      float sh = smoothstep(0.03, 0.02, abs(abs(lu + 0.05) - 0.13)) * 0.4;
      col *= 1.0 - sh * (1.0 - rail);
      vec3 alu = srgb(vec3(0.72, 0.75, 0.77)) * (1.05 - 0.45 * d);
      col = mix(col, alu * 0.82, rung);
      col = mix(col, alu, rail);
    }
    return col;
  #elif MODE == 29
    // The sides of the Ice Rink's hole: sawn ice. Blue white at the lip
    // where the lamps reach it, going down through clear blue to a deep
    // blue green at the water. The saw's strokes stand in it as faint
    // upright lines, beds of cloudy ice lie across it, a few bubbles are
    // caught in it, and at the waterline it is wet and dark.
    float saw = 0.88 + 0.12 * smoothstep(0.3, 0.5, abs(fract(u * 10.0 + 0.4 * noise(vec2(u * 3.0, 1.7))) - 0.5) * 2.0);
    float bed = noise(vec2(u * 1.6, y * 30.0));
    vec3 col = mix(uC, mix(uC, uA, 0.8), smoothstep(0.0, 0.9, d));
    col *= saw * (0.88 + 0.22 * bed);
    col = mix(col, uC * 1.06, smoothstep(0.12, 0.02, d));
    col = mix(col, uC * 1.1, 0.5 * smoothstep(0.9, 0.97, noise(vec2(u * 26.0, y * 52.0))));
    col *= 1.0 - 0.5 * smoothstep(0.84, 1.0, d);
    return col;
  #else
    // The lip round a liquid: the bank or the stone it sits in.
    return uB * (1.1 - 0.5 * d) * (0.8 + 0.4 * noise(vec2(u * 10.0, y * 40.0)));
  #endif
  }

  #if MODE == 23
  // The batter's own surface, as a height: a thick swirl wound slowly
  // into the middle, folded in ridges, heaped a little where the whisk
  // last let it fall.
  float batterHeight(vec2 q, float t) {
    float r = length(q);
    float a = atan(q.y, q.x);
    float w = fbm(q * 1.7 + vec2(t * 0.02, -t * 0.015));
    float s = sin(a * 2.0 + r * 10.5 - t * 0.4 + w * 2.6);
    float fold = smoothstep(-0.55, 0.95, s);
    // The ribbon: where it was last poured, lying on top in a loose loop until it sinks in.
    vec2 rq = q - vec2(0.1, -0.06);
    float ra = atan(rq.y, rq.x);
    float rr = length(rq) - (0.2 + 0.05 * sin(ra * 3.0 + t * 0.25));
    float ribbon = smoothstep(0.055, 0.0, abs(rr)) * smoothstep(-2.6, -1.2, ra) * (0.6 + 0.4 * sin(t * 0.2));
    return fold * 0.55 + 0.3 * smoothstep(0.8, 0.0, r) + w * 0.18 + ribbon * 0.4;
  }
  #endif

  // ---- What is at the bottom ---------------------------------------
  vec3 bottomColor(vec2 q, vec3 rd, float dy, float t) {
  #if MODE == 1
    // Open space under the station: stars at a distance, so they slide
    // past the opening as the camera tilts.
    vec2 s = q + rd.xz / dy * 2.5;
    vec3 col = uB + srgb(vec3(0.16, 0.09, 0.3)) * smoothstep(0.45, 0.85, fbm(s * 0.9)) * 0.6;
    vec2 g = s * 8.0;
    vec2 cell = floor(g);
    float h = hash(cell);
    float star = smoothstep(0.12, 0.0, length(fract(g) - 0.5 - 0.3 * (hash2(cell) - 0.5)));
    float tw = 0.6 + 0.4 * sin(t * 2.0 + h * 40.0);
    col += vec3(1.0) * star * step(0.86, h) * tw;
    vec2 g2 = s * 3.0;
    vec2 c2 = floor(g2);
    col += srgb(vec3(0.75, 0.9, 1.0)) * smoothstep(0.1, 0.0, length(fract(g2) - 0.5)) * step(0.92, hash(c2 + 9.0)) * 1.4;
    return col;
  #elif MODE == 2
    // A bright core far below, fading out to the haze at the walls.
    return uC * (0.22 + 0.9 * exp(-dot(q, q) * 2.2) + 0.08 * noise(q * 3.0 + t * 0.2));
  #elif MODE == 3
    // Fields far below, seen through haze.
    vec2 f = (q + rd.xz / dy * 5.0) * 2.2;
    f += 0.35 * vec2(noise(f * 0.7), noise(f * 0.7 + 4.0));
    vec2 cell = floor(f * vec2(1.6, 2.1));
    float h = hash(cell);
    vec3 field = h < 0.3 ? srgb(vec3(0.49, 0.7, 0.34)) : h < 0.55 ? srgb(vec3(0.62, 0.76, 0.36))
               : h < 0.75 ? srgb(vec3(0.85, 0.78, 0.4)) : h < 0.9 ? srgb(vec3(0.36, 0.58, 0.3)) : srgb(vec3(0.68, 0.53, 0.33));
    vec2 e = fract(f * vec2(1.6, 2.1));
    float hedge = 1.0 - smoothstep(0.0, 0.06, min(min(e.x, 1.0 - e.x), min(e.y, 1.0 - e.y)));
    field = mix(field, srgb(vec3(0.24, 0.4, 0.2)), hedge * 0.8);
    float river = smoothstep(0.08, 0.02, abs(sin(f.x * 0.8) * 0.6 + f.y * 0.25 - 0.4));
    field = mix(field, srgb(vec3(0.45, 0.65, 0.85)), river);
    vec3 col = mix(field, uB, 0.3);
    float wisp = smoothstep(0.55, 0.8, fbm(q * 1.3 + vec2(t * 0.04, 0.0)));
    return mix(col, vec3(1.0), wisp * 0.6);
  #elif MODE == 4
    // The crater floor: regolith with small craters of its own.
    float n = fbm(q * 4.0);
    vec3 col = uA * (0.55 + 0.4 * n);
    vec2 c = q * 2.6;
    vec2 cc = floor(c);
    float cd = length(fract(c) - 0.5 - 0.3 * (hash2(cc) - 0.5)) * (0.8 + 0.5 * hash(cc + 2.0));
    float pit = step(0.8, hash(cc));
    col *= 1.0 - pit * 0.35 * smoothstep(0.22, 0.12, cd);
    col *= 1.0 + pit * 0.3 * smoothstep(0.05, 0.0, abs(cd - 0.22));
    return col;
  #elif MODE == 11
    // A lit room: warm floorboards and a round rug.
    float board = floor(q.x * 4.0);
    vec3 col = uB * (0.8 + 0.3 * hash(vec2(board, 1.0)));
    col *= 1.0 - 0.4 * smoothstep(0.9, 1.0, fract(q.x * 4.0));
    float rug = smoothstep(0.62, 0.58, length(q - vec2(0.1, -0.1)));
    col = mix(col, srgb(vec3(0.75, 0.33, 0.33)) * (0.85 + 0.15 * step(0.5, fract(length(q) * 8.0))), rug);
    return col * 1.25 + uC * 0.25;
  #elif MODE == 12
    // The sea under the hull, in the ship's shadow.
    vec2 s = q + rd.xz / dy * 1.4;
    vec2 c = cells(s * 2.0 + vec2(t * 0.15, t * 0.1), t);
    vec3 col = mix(uB, uC, 0.35 + 0.25 * sin(s.x * 2.0 + s.y * 1.3 + t * 0.8) + 0.2 * noise(s * 3.0));
    col = mix(col, vec3(0.8), smoothstep(0.05, 0.0, c.x) * 0.18);
    return col * 0.8;
  #elif MODE == 13
    // A jumble of toys: balls, blocks and stars in bright paint.
    vec2 g = q * 2.6;
    vec2 cell = floor(g);
    vec2 f = fract(g) - 0.5 - 0.25 * (hash2(cell) - 0.5);
    float h = hash(cell);
    vec3 paint = h < 0.25 ? srgb(vec3(0.9, 0.36, 0.33)) : h < 0.5 ? srgb(vec3(0.3, 0.56, 0.86))
               : h < 0.75 ? srgb(vec3(0.96, 0.78, 0.3)) : srgb(vec3(0.38, 0.74, 0.45));
    float shape = h < 0.4 ? length(f) - 0.33 : h < 0.75 ? max(abs(f.x), abs(f.y)) - 0.3 : abs(f.x) + abs(f.y) - 0.38;
    vec3 col = mix(uB, paint * (0.75 + 0.45 * (0.5 - f.y)), smoothstep(0.02, -0.02, shape));
    return col;
  #elif MODE == 15
    // Sunlit water far down the well: slow ripples, and the sun's
    // reflection lying on it, a gold disc with rays wavering round it.
    float rip = sin(q.x * 7.0 + q.y * 3.0 + t * 1.2 + noise(q * 2.5 + t * 0.1) * 4.0) * 0.5 + 0.5;
    vec3 col = mix(uA * 0.45, uA, 0.35 + 0.4 * rip);
    float r = length(q);
    float ang = atan(q.y, q.x);
    float rays = smoothstep(0.2, 0.9, sin(ang * 8.0 + t * 0.4) * 0.5 + 0.5) * smoothstep(0.62, 0.22, r);
    col = mix(col, uC, rays * 0.35);
    col = mix(col, uC, smoothstep(0.27, 0.13, r + 0.03 * sin(ang * 5.0 + t * 2.0)));
    return col;
  #elif MODE == 16
    // The dragon's coins at the bottom of the hole: heaped, so the middle
    // of the heap is nearer and brighter and its edges fall away into the
    // dark under the walls. Three layers of coins of three sizes, each an
    // oval lying its own way with a darker rim and a raised middle, a
    // jewel among them here and there, and a slow glint that comes to one
    // coin and then another.
    float rim = clamp(max(abs(q.x), abs(q.y)) / uHalf, 0.0, 1.0);
    float heap = 1.0 - 0.72 * smoothstep(0.25, 1.0, rim);
    vec3 col = uA * 0.2;
    for (int layer = 0; layer < 3; layer++) {
      float fl = float(layer);
      vec2 g = q * (2.3 + fl * 0.9) + vec2(3.7, 1.9) * fl + 0.31;
      vec2 cell = floor(g);
      float h = hash(cell + 7.3 * fl);
      vec2 f = fract(g) - 0.5 - 0.26 * (hash2(cell + 2.1 * fl) - 0.5);
      float a = h * 6.2831;
      float tilt = 0.45 + 0.55 * hash(cell + 3.3 + fl);
      vec2 dd = vec2(cos(a) * f.x + sin(a) * f.y, (-sin(a) * f.x + cos(a) * f.y) / tilt);
      float dist = length(dd);
      float r = 0.4 + 0.07 * h;
      float body = smoothstep(r, r - 0.045, dist);
      vec3 coin = uA * (0.66 + 0.5 * h + 0.1 * fl);
      coin = mix(coin, uA * 0.42, smoothstep(r - 0.13, r - 0.06, dist));
      coin = mix(coin, uA * 0.56, smoothstep(0.045, 0.0, abs(dist - r * 0.52)) * 0.6);
      coin += uC * smoothstep(0.22, 0.0, length(dd - vec2(0.14, -0.14))) * 0.3;
      // One in nine is a jewel, not a coin: rose or sea-green, cut in facets.
      float gem = step(0.89, hash(cell + 11.7 + fl));
      vec3 jewel = mix(srgb(vec3(0.82, 0.35, 0.47)), srgb(vec3(0.35, 0.78, 0.85)), step(0.5, hash(cell + 5.1)));
      jewel *= 0.7 + 0.6 * step(0.0, dd.x * dd.y);
      coin = mix(coin, jewel, gem * step(dist, r * 0.62));
      float tw = pow(max(sin(t * 0.9 + h * 37.0), 0.0), 10.0);
      coin += uC * tw * smoothstep(0.3, 0.0, dist) * 0.9;
      // The shadow the coin throws on what lies under it.
      col *= 1.0 - 0.5 * smoothstep(r + 0.14, r, length(dd + vec2(0.07, -0.07))) * (1.0 - body);
      col = mix(col, coin, body);
    }
    return col * heap;
  #elif MODE == 17
    // The bottom of the burrow: dark earth with a little straw in it, and
    // a rabbit sitting there looking up. Two long ears (one twitches), a
    // round head, white cheeks, a pink nose that never stops, bright eyes
    // that blink now and then. +y here is toward the player, so the ears
    // are at the top of the screen and the chin at the bottom.
    vec3 col = uB * (0.9 + 0.8 * fbm(q * 3.0));
    col = mix(col, srgb(vec3(0.74, 0.62, 0.38)), smoothstep(0.78, 0.84, noise(q * vec2(19.0, 5.0) + 7.0)) * 0.45);
    vec3 fur = srgb(vec3(0.74, 0.62, 0.49));
    vec3 furDark = srgb(vec3(0.58, 0.46, 0.36));
    for (int i = 0; i < 2; i++) {
      float s = i == 0 ? -1.0 : 1.0;
      float lean = s * 0.3 + (i == 0 ? 0.0 : 0.22 * smoothstep(0.6, 1.0, sin(t * 0.8)) * sin(t * 9.0));
      vec2 e = q - vec2(s * 0.17, -0.2);
      e = vec2(cos(lean) * e.x + sin(lean) * e.y, -sin(lean) * e.x + cos(lean) * e.y) - vec2(0.0, -0.3);
      float ear = length(e / vec2(0.115, 0.33));
      col = mix(col, furDark, smoothstep(1.04, 0.96, ear));
      col = mix(col, srgb(vec3(0.95, 0.72, 0.72)), smoothstep(1.05, 0.9, length((e - vec2(0.0, 0.03)) / vec2(0.06, 0.25))));
    }
    float head = length((q - vec2(0.0, 0.06)) / vec2(0.34, 0.31));
    col = mix(col, fur * (1.08 - 0.22 * head), smoothstep(1.03, 0.97, head));
    float muzzle = length((q - vec2(0.0, 0.2)) / vec2(0.2, 0.135));
    col = mix(col, uC, smoothstep(1.05, 0.85, muzzle));
    col = mix(col, furDark, smoothstep(0.012, 0.004, abs(q.x)) * step(0.17, q.y) * step(q.y, 0.3) * step(muzzle, 1.0));
    float nose = length((q - vec2(0.0, 0.14 + 0.008 * sin(t * 6.0))) / vec2(0.05, 0.038));
    col = mix(col, srgb(vec3(0.9, 0.52, 0.58)), smoothstep(1.1, 0.8, nose));
    float blink = smoothstep(0.985, 0.995, sin(t * 0.9));
    for (int i = 0; i < 2; i++) {
      float s = i == 0 ? -1.0 : 1.0;
      vec2 ey = q - vec2(s * 0.155, 0.0);
      float eye = length(ey / vec2(0.052, mix(0.062, 0.012, blink)));
      col = mix(col, srgb(vec3(0.1, 0.07, 0.07)), smoothstep(1.1, 0.85, eye));
      col = mix(col, vec3(1.0), smoothstep(0.024, 0.012, length(ey - vec2(0.018, -0.022))) * (1.0 - blink));
    }
    return col;
  #elif MODE == 18
    // What a die lands on: the crash mat, a fat cushion in raspberry and
    // cream stripes with a gold star in the middle of it, on the dark
    // boards under the ring, with the confetti that went down with the
    // last one lying on it and glinting by turns.
    vec3 col = uB * (1.2 + 0.5 * noise(q * vec2(3.0, 14.0)));
    vec2 m = abs(q) - vec2(0.56);
    float mat = length(max(m, 0.0)) + min(max(m.x, m.y), 0.0) - 0.16;
    vec3 rasp = srgb(vec3(0.63, 0.12, 0.39));
    vec3 cloth = mix(rasp, uA, step(0.5, fract(q.x * 2.5 + 0.25)));
    // Buttoned: the cushion dips at each button, so it is darker there and lighter between.
    vec2 bq = fract(q * 2.5 + 0.25) - 0.5;
    cloth *= 0.82 + 0.22 * smoothstep(0.0, 0.45, length(bq));
    cloth *= 0.75 + 0.3 * smoothstep(0.0, -0.3, mat);
    col = mix(col * (1.0 - 0.5 * smoothstep(0.2, 0.0, mat)), cloth, smoothstep(0.012, -0.012, mat));
    // The star.
    vec2 sp = vec2(abs(q.x), -q.y);
    const vec2 k1 = vec2(0.809016994375, -0.587785252292);
    const vec2 k2 = vec2(-0.809016994375, -0.587785252292);
    sp -= 2.0 * max(dot(k1, sp), 0.0) * k1;
    sp -= 2.0 * max(dot(k2, sp), 0.0) * k2;
    sp.x = abs(sp.x);
    sp.y -= 0.22;
    vec2 ba = 0.46 * vec2(0.587785252292, 0.809016994375) - vec2(0.0, 1.0);
    float hh = clamp(dot(sp, ba) / dot(ba, ba), 0.0, 0.22);
    float starD = length(sp - ba * hh) * sign(sp.y * ba.x - sp.x * ba.y);
    col = mix(col, uC * 1.1, smoothstep(0.012, -0.012, starD));
    // Confetti.
    vec2 g = q * 7.0 + 3.1;
    vec2 cell = floor(g);
    float h = hash(cell);
    vec2 f = fract(g) - 0.5 - 0.3 * (hash2(cell) - 0.5);
    float bit = smoothstep(0.13, 0.09, max(abs(f.x), abs(f.y) * 1.6)) * step(0.62, h);
    vec3 paper = h < 0.72 ? srgb(vec3(0.95, 0.9, 0.78)) : h < 0.82 ? srgb(vec3(0.89, 0.72, 0.78)) : h < 0.92 ? srgb(vec3(0.62, 0.82, 0.78)) : srgb(vec3(0.95, 0.85, 0.54));
    paper *= 0.85 + 0.35 * pow(max(sin(t * 0.8 + h * 40.0), 0.0), 6.0);
    return mix(col, paper, bit);
  #elif MODE == 19
    // Down through the oak: the dark of the tree, a glimpse of sunlit
    // grass a long way below where the leaves part, and three layers of
    // leaves at three depths, so that they slide over one another as
    // the camera tilts and stir a little in the air. The rope ladder
    // comes off the far side and goes on down among them, smaller as
    // it goes.
    vec3 col = uB * 0.7;
    vec2 ground = q + rd.xz / dy * 2.4;
    col = mix(col, srgb(vec3(0.6, 0.74, 0.38)), smoothstep(0.5, 0.74, fbm(ground * 0.8 + 2.0)) * 0.6);
    float k = clamp((q.y + uHalf) / (uHalf * 1.15), 0.0, 1.0);
    for (int layer = 0; layer < 3; layer++) {
      float fl = float(layer);
      if (layer == 2) {
        // The ladder passes between the top leaves and the rest.
        float halfW = mix(0.3, 0.15, k);
        float ropes = smoothstep(0.04, 0.02, abs(abs(q.x) - halfW));
        float rung = smoothstep(0.035, 0.018, abs(fract(k * 6.0 + 0.5) - 0.5) / 6.0 * uHalf * 1.15) * step(abs(q.x), halfW + 0.02);
        vec3 ladder = mix(srgb(vec3(0.72, 0.53, 0.3)), uC * (0.84 + 0.16 * sin(q.y * 70.0)), ropes);
        col = mix(col, ladder * (0.95 - 0.5 * k), max(ropes, rung) * (1.0 - smoothstep(0.75, 0.9, k)));
      }
      vec2 s = q + rd.xz / dy * (1.1 - 0.45 * fl);
      vec2 g = s * (2.5 + fl * 0.35) + vec2(3.7, 1.9) * fl + 0.31;
      vec2 cell = floor(g);
      float h = hash(cell + 7.3 * fl);
      if (h < 0.1 + 0.2 * fl) continue;
      vec2 f = fract(g) - 0.5 - 0.3 * (hash2(cell + 2.1 * fl) - 0.5);
      float a = h * 6.2831 + 0.1 * sin(t * 0.7 + h * 20.0);
      vec2 dd = vec2(cos(a) * f.x + sin(a) * f.y, -sin(a) * f.x + cos(a) * f.y);
      float along = dd.x / 0.47;
      float wide = 0.21 * (1.0 - along * along) * (1.0 - 0.2 * along);
      float inl = step(abs(along), 1.0);
      float outD = abs(dd.y) - max(wide, 0.0);
      float body = smoothstep(0.012, -0.012, outD) * inl;
      vec3 leaf = mix(uB * 1.7, uA, 0.3 + 0.35 * fl) * (0.78 + 0.44 * h);
      leaf *= 1.0 + 0.13 * sign(dd.y) * sin(a + 0.8);
      leaf = mix(leaf, leaf * 1.4 + 0.02, smoothstep(0.026, 0.008, abs(dd.y)) * smoothstep(1.0, 0.8, abs(along)));
      leaf *= 1.0 - 0.25 * smoothstep(-0.05, 0.0, outD);
      // What it shades below it.
      col *= 1.0 - 0.5 * smoothstep(0.1, 0.0, outD) * inl * (1.0 - body);
      col = mix(col, leaf, body);
    }
    return col;
  #elif MODE == 20
    // The bottom of the pothole: bare earth with stones in it, a yellow
    // pipe uncovered across the far side, lumps of the tarmac that fell
    // in, and a small puddle of rain that has gathered at the near side,
    // a ripple crossing it now and then. Earth first, so that nobody
    // takes it for a pool.
    vec3 col = uA * (0.62 + 0.55 * fbm(q * 3.2 + 4.0));
    vec2 st = cells(q * 8.0 + 1.7, 0.0);
    col = mix(col, srgb(vec3(0.68, 0.62, 0.52)) * (0.75 + 0.35 * st.y), step(0.74, st.y) * smoothstep(0.12, 0.26, st.x));
    // The puddle.
    float pr = length((q - vec2(0.2, 0.36)) / vec2(0.44, 0.27)) + 0.3 * (noise(q * 4.0 + 9.0) - 0.5);
    col *= 1.0 - 0.3 * smoothstep(1.4, 1.0, pr);
    vec3 rain = mix(uC * 0.55, uC, smoothstep(1.0, 0.25, pr));
    rain += uC * 0.25 * smoothstep(0.75, 1.0, sin(pr * 11.0 - t * 1.1)) * smoothstep(1.0, 0.5, pr);
    col = mix(col, rain, smoothstep(1.0, 0.93, pr));
    // Lumps of tarmac: dark and flat-topped, a lit edge, a shadow on the earth beside each.
    vec2 lg = q * 2.7 + vec2(0.4, 2.3);
    vec2 lc = floor(lg);
    float lh = hash(lc);
    vec2 lf = fract(lg) - 0.5 - 0.2 * (hash2(lc) - 0.5);
    float la = lh * 6.2831;
    vec2 lr = vec2(cos(la) * lf.x + sin(la) * lf.y, -sin(la) * lf.x + cos(la) * lf.y);
    float lump = max(abs(lr.x) * 0.8 + abs(lr.y) * 0.5, abs(lr.y)) - (0.15 + 0.1 * lh);
    float isLump = step(0.55, lh);
    vec2 ls = lr + vec2(cos(la) * 0.06 - sin(la) * 0.06, -sin(la) * 0.06 - cos(la) * 0.06);
    float shade = max(abs(ls.x) * 0.8 + abs(ls.y) * 0.5, abs(ls.y)) - (0.15 + 0.1 * lh);
    col *= 1.0 - 0.45 * isLump * smoothstep(0.03, -0.02, shade);
    col = mix(col, uB * (1.15 + 0.9 * smoothstep(-0.05, 0.0, lump)), isLump * smoothstep(0.012, -0.012, lump));
    // The pipe: round, so light along its top and dark down its sides, a collar where two lengths join.
    float py = (q.y + 0.42) / 0.17;
    col *= 1.0 - 0.45 * smoothstep(1.9, 1.0, py) * step(1.0, py);
    vec3 pipe = srgb(vec3(0.86, 0.7, 0.32)) * (0.5 + 0.62 * sqrt(max(1.0 - py * py, 0.0)));
    pipe += vec3(0.16) * smoothstep(0.3, 0.0, abs(py + 0.3));
    float collar = abs(fract(q.x * 0.9 + 0.2) - 0.5);
    pipe *= 1.0 - 0.3 * smoothstep(0.05, 0.035, collar) + 0.18 * smoothstep(0.035, 0.0, abs(collar - 0.07));
    return mix(col, pipe, smoothstep(1.0, 0.94, abs(py)));
  #elif MODE == 21
    // The golf hole. The square is a shallow dish of felt, darker toward
    // the middle where it runs down into the cup, and the cup is a round
    // white one sunk in it: followed on down, the way the shaft itself
    // is, so that its far wall shows and its bottom is a long way under
    // the green. A ball has stopped at the bottom of it. Dark and round
    // and dry: nobody takes it for a pool.
    const float RC = 0.64;
    const float CUP = 0.8;
    float r = length(q);
    vec3 col = uA * (0.66 + 0.4 * smoothstep(0.5, 1.25, r)) * (0.94 + 0.12 * noise(q * 40.0));
    // The mower's ring round the cup, and the cup's own rim.
    col *= 1.0 - 0.18 * smoothstep(0.05, 0.0, abs(r - 0.86));
    col = mix(col, uC, smoothstep(RC + 0.085, RC + 0.07, r));
    col *= 1.0 - 0.25 * smoothstep(RC + 0.02, RC + 0.07, r) * smoothstep(RC + 0.085, RC + 0.07, r);
    if (r < RC) {
      vec2 dir = rd.xz;
      float a = dot(dir, dir);
      float b = dot(q, dir);
      float c = dot(q, q) - RC * RC;
      float sw = a > 1e-6 ? (-b + sqrt(max(b * b - a * c, 0.0))) / a : 1e4;
      float sb = CUP / dy;
      if (sw < sb) {
        // The cup's wall: white plastic, ribbed, lit on the side that faces the sun and dark toward the bottom.
        vec2 hit = (q + dir * sw) / RC;
        float k = sw * dy / CUP;
        float lit = 0.74 + 0.26 * dot(-hit, normalize(vec2(-0.55, -0.83)));
        col = uC * lit * (1.0 - 0.62 * k);
        col *= 1.0 - 0.12 * smoothstep(0.42, 0.5, abs(fract(k * 5.0) - 0.5));
      } else {
        // The bottom: dark, three drain holes, the socket the flag stands in, and the ball.
        vec2 bq = q + dir * sb;
        float br = length(bq);
        col = uB * (1.5 + 0.9 * smoothstep(0.1, 0.6, br));
        col = mix(col, uC * 0.5, smoothstep(0.012, -0.012, abs(br - 0.11) - 0.025));
        for (int i = 0; i < 3; i++) {
          float an = 0.6 + float(i) * 2.0944;
          col *= 1.0 - 0.6 * smoothstep(0.05, 0.035, length(bq - 0.4 * vec2(cos(an), sin(an))));
        }
        vec2 bp = bq - vec2(0.24, 0.2);
        float bd = length(bp);
        col *= 1.0 - 0.55 * smoothstep(0.34, 0.2, length(bp - vec2(-0.05, 0.06)));
        vec3 ballCol = uC * (0.7 + 0.42 * smoothstep(0.24, 0.0, length(bp - vec2(0.06, -0.07))));
        vec2 dg = bp * 14.0;
        ballCol *= 1.0 - 0.1 * smoothstep(0.3, 0.2, length(fract(dg + vec2(0.5 * floor(dg.y), 0.0)) - 0.5));
        col = mix(col, ballCol, smoothstep(0.215, 0.2, bd));
        col *= 0.55 + 0.45 * smoothstep(RC, RC - 0.22, br);
      }
    }
    return col;
  #elif MODE == 23
    // The mixing bowl. The square is the counter itself, cut away
    // round a big steel bowl and dusted with the flour that missed
    // it; the bowl has a rolled rim that catches the light and
    // brushed steel sides going down to the batter, and the batter is
    // thick: a slow swirl with real folds in it, lit from the side the
    // sun is on, glossy on the ridges and deeper gold in the troughs.
    const float RB = 0.96;
    const float RIM = 0.095;
    const float RL = 0.72;
    float r = length(q);
    float a = atan(q.y, q.x);
    // The counter: end-grain blocks, a hair of dark between.
    vec2 bq = q * 3.5 + vec2(0.5 * floor(q.y * 3.5), 0.0);
    vec2 bf = fract(bq);
    float tone = hash(floor(bq));
    vec3 col = uB * (0.78 + 0.3 * tone) * (0.94 + 0.1 * noise(q * 40.0));
    col *= 1.0 - 0.3 * smoothstep(0.05, 0.0, min(min(bf.x, 1.0 - bf.x), min(bf.y, 1.0 - bf.y)));
    // Flour on it, thick against the bowl and thinning away.
    float dust = smoothstep(RB + 0.2, RB + 0.02, r) * smoothstep(0.35, 0.7, fbm(q * 6.0 + 3.0)) * (0.5 + 0.5 * hash(floor(q * 90.0)));
    col = mix(col, srgb(vec3(0.95, 0.92, 0.85)), dust * 0.55);
    // The bowl's shadow on the counter, on the side away from the light.
    col *= 1.0 - 0.3 * smoothstep(RB + 0.12, RB, r) * (0.5 - 0.5 * dot(q / max(r, 1e-4), normalize(vec2(0.55, 0.83))));
    if (r < RB) {
      // Which way this bit of the bowl faces, against the light: steel shows it as bands.
      float sun = dot(q / max(r, 1e-4), normalize(vec2(0.55, 0.83)));
      if (r > RB - RIM) {
        // The rolled rim: a bright line along its crown, brighter still toward the light.
        float k = (r - (RB - RIM)) / RIM;
        float crown = 1.0 - abs(k - 0.5) * 2.0;
        col = uC * (0.42 + 0.5 * sqrt(max(crown, 0.0)) + 0.16 * sun);
        col += vec3(0.6) * smoothstep(0.55, 1.0, crown) * (pow(max(sun, 0.0), 6.0) + 0.35 * pow(max(-sun, 0.0), 10.0));
      } else if (r > RL) {
        // The side of the bowl, going down: brushed, the light sliding round it, the batter mirrored dimly low down.
        float k = (r - RL) / (RB - RIM - RL);
        float band = 0.5 + 0.5 * cos(a * 2.0 - 1.1);
        col = uC * (0.22 + 0.3 * band + 0.34 * k - 0.14 * sun);
        col *= 0.95 + 0.08 * noise(vec2(a * 60.0, r * 6.0));
        col = mix(col, uA * 0.7, (1.0 - k) * 0.35);
        // A smear of batter up the side where the whisk went round.
        float smear = smoothstep(0.35, 0.75, fbm(vec2(a * 2.6, 1.7))) * smoothstep(0.75, 0.0, k);
        col = mix(col, uA * 0.92, smear * 0.85);
      } else {
        const float E = 0.03;
        float h0 = batterHeight(q, t);
        float hx = batterHeight(q + vec2(E, 0.0), t) - h0;
        float hz = batterHeight(q + vec2(0.0, E), t) - h0;
        vec3 n = normalize(vec3(-hx * 5.5, E * 10.0, -hz * 5.5));
        vec3 l = normalize(vec3(0.42, 0.75, 0.52));
        float diff = dot(n, l);
        // Deeper and more golden in the troughs, pale cream on the ridges.
        vec3 deep = uA * vec3(0.74, 0.58, 0.34);
        col = mix(deep, uA, smoothstep(0.25, 1.0, h0));
        col *= 0.56 + 0.58 * smoothstep(0.1, 0.95, diff);
        // The gloss: it is wet. A soft highlight on whatever faces the light and the camera.
        vec3 hv = normalize(l - rd);
        col += vec3(1.0, 0.97, 0.9) * pow(max(dot(n, hv), 0.0), 26.0) * 0.5;
        // Bubbles: a few, small, each a pale ring.
        vec2 uq = q * 4.2;
        vec2 uc = floor(uq);
        float ud = length(fract(uq) - 0.5 - 0.3 * (hash2(uc) - 0.5));
        float bubble = step(0.72, hash(uc + 4.7)) * smoothstep(0.02, 0.0, abs(ud - 0.06 - 0.03 * hash(uc)));
        col = mix(col, uA * 1.12, bubble * 0.5);
        // The bowl's own shade over the batter along the side the light comes from.
        col *= 0.7 + 0.3 * smoothstep(RL, RL - 0.22, r + 0.1 * sun);
      }
    }
    return col;
  #elif MODE == 24
    // The bottom of the track bed: a length of railway line. Ballast,
    // every stone its own grey; sleepers across it, each with its grain
    // and a shadow beside it; and two steel rails running toward the
    // player, polished bright along the top where the wheels go, sat in
    // an iron chair on every sleeper.
    vec2 st = cells(q * 17.0 + 3.1, 0.0);
    vec3 col = uA * (0.66 + 0.55 * st.y) * (0.72 + 0.28 * smoothstep(0.0, 0.14, st.x));
    col *= 0.88 + 0.24 * fbm(q * 3.0 + 5.0);
    float sz = q.y / 0.4 + 0.5;
    float sf = abs(fract(sz) - 0.5);
    float inx = smoothstep(0.78, 0.74, abs(q.x));
    float sl = smoothstep(0.215, 0.185, sf) * inx;
    col *= 1.0 - 0.42 * smoothstep(0.31, 0.2, sf) * inx * (1.0 - sl);
    float sid = floor(sz);
    vec3 timber = srgb(vec3(0.44, 0.32, 0.23)) * (0.78 + 0.3 * hash(vec2(sid, 3.0)));
    timber *= 0.85 + 0.3 * noise(vec2(q.x * 24.0 + sid * 5.0, q.y * 4.0));
    timber *= 1.0 + 0.25 * smoothstep(0.12, 0.2, sf) * step(fract(sz), 0.5);
    col = mix(col, timber, sl);
    float rx = abs(abs(q.x) - 0.43);
    // The chairs, where a rail crosses a sleeper.
    float chair = smoothstep(0.125, 0.105, rx) * smoothstep(0.13, 0.11, sf);
    col = mix(col, srgb(vec3(0.24, 0.25, 0.28)), chair);
    // The rails: their shadow on the side away from the light, then the rail itself.
    float shx = abs(abs(q.x + 0.045) - 0.43);
    col *= 1.0 - 0.45 * smoothstep(0.1, 0.04, shx);
    vec3 rail = mix(uC * 0.42, uC * 1.2, smoothstep(0.034, 0.012, rx));
    rail *= 0.92 + 0.12 * noise(vec2(q.y * 9.0, floor(q.x + 2.0)));
    col = mix(col, rail, smoothstep(0.06, 0.048, rx));
    return col;
  #elif MODE == 25
    // The mini bowl, drained. The square is the park's own floor; let
    // into it is a round bowl with a coping of pale pool blocks, a band
    // of small tiles under the coping, and smooth concrete curving down
    // to a drain. The bowl is followed on down as a real hollow, so
    // that it turns with the camera, its sunny side bright and the side
    // under the sun in shade. Somebody's board lies in it on its back.
    const float RB = 0.95;
    const float RC = 0.83;
    const float DEEP = 0.66;
    float r = length(q);
    vec3 col = uB * (0.9 + 0.2 * fbm(q * 5.0 + 2.0)) * (0.96 + 0.08 * hash(floor(q * 60.0)));
    // A line of paint round the bowl on the floor, and the grime against the coping.
    col = mix(col, srgb(vec3(0.82, 0.51, 0.44)), 0.8 * smoothstep(0.03, 0.015, abs(r - 1.08)));
    col *= 1.0 - 0.25 * smoothstep(RB + 0.1, RB, r);
    if (r < RB) {
      vec2 sunward = normalize(vec2(0.55, 0.83));
      if (r > RC) {
        // The coping: rounded blocks, a joint between each, a bright crown along the round of them.
        float k = (r - RC) / (RB - RC);
        float a = atan(q.y, q.x);
        float joint = smoothstep(0.88, 0.96, abs(fract(a * 18.0 / 6.2832) - 0.5) * 2.0);
        float crown = sqrt(max(1.0 - abs(k - 0.5) * 2.0, 0.0));
        col = uC * (0.6 + 0.34 * crown + 0.1 * dot(q / max(r, 1e-4), sunward) * (k - 0.5) * 2.0);
        col *= 1.0 - 0.3 * joint * crown;
      } else {
        // Follow the ray on down to the bowl: y = -DEEP * (1 - rho^2 / RC^2).
        vec2 dir = rd.xz;
        float A = DEEP * dot(dir, dir) / (RC * RC);
        float B = 2.0 * DEEP * dot(q, dir) / (RC * RC) + dy;
        float C = DEEP * r * r / (RC * RC) - DEEP;
        float s = A > 1e-5 ? (-B + sqrt(max(B * B - 4.0 * A * C, 0.0))) / (2.0 * A) : -C / B;
        vec2 hq = q + dir * s;
        float hr = length(hq);
        float down = DEEP * (1.0 - hr * hr / (RC * RC));
        vec3 n = normalize(vec3(-2.0 * DEEP * hq.x / (RC * RC), 1.0, -2.0 * DEEP * hq.y / (RC * RC)));
        vec3 l = normalize(vec3(0.42, 0.75, 0.52));
        float diff = dot(n, l);
        float ha = atan(hq.y, hq.x);
        // The concrete: floated smooth, a little cloud in it, streaks of old rain running down to the drain.
        vec3 conc = uA * (0.92 + 0.14 * fbm(hq * 5.0 + 7.0));
        conc *= 1.0 - 0.06 * smoothstep(0.55, 0.8, noise(vec2(ha * 9.0, 2.0))) * smoothstep(0.1, 0.5, hr);
        col = conc;
        // The band of tile under the coping: small squares, two blues and a pale one, a line of grout between.
        if (down < 0.15) {
          float tu = ha * 30.0 / 6.2832;
          float tv = down / 0.075;
          vec2 tf = vec2(fract(tu), fract(tv));
          float pick = hash(vec2(floor(tu), floor(tv)));
          vec3 tile = pick < 0.5 ? srgb(vec3(0.37, 0.62, 0.69)) : (pick < 0.8 ? srgb(vec3(0.27, 0.47, 0.6)) : srgb(vec3(0.86, 0.9, 0.88)));
          float grout = max(smoothstep(0.1, 0.03, min(tf.x, 1.0 - tf.x)), smoothstep(0.12, 0.04, min(tf.y, 1.0 - tf.y)));
          col = mix(tile, srgb(vec3(0.8, 0.82, 0.8)), grout);
        } else {
          // The tide line under the tile, where the water used to stand.
          col *= 1.0 - 0.2 * smoothstep(0.2, 0.15, down);
        }
        // Lit from the side the sun is on; the coping's own shadow lies on the bowl under that side.
        col *= 0.46 + 0.66 * smoothstep(0.2, 1.0, diff);
        col *= 1.0 - 0.3 * smoothstep(0.1, 1.0, down / DEEP);
        // The sun on the smooth concrete of the far side: a soft sheen.
        col += vec3(0.1) * smoothstep(0.9, 1.0, diff) * smoothstep(0.15, 0.4, down);
        // The drain at the bottom: a round steel grate, slots across it, a dark ring of damp round it.
        col *= 1.0 - 0.3 * smoothstep(0.2, 0.09, hr);
        if (hr < 0.085) {
          float slot = smoothstep(0.3, 0.2, abs(fract(hq.x * 28.0) - 0.5));
          col = mix(uC * 0.42, uB * 0.25, slot * smoothstep(0.075, 0.06, hr));
        }
        // The board, lying on its back a little way up the side: its painted belly, a star, two trucks, four wheels.
        vec2 bp = hq - vec2(-0.26, 0.2);
        float ca = cos(0.7);
        float sa = sin(0.7);
        vec2 bl = vec2(bp.x * ca + bp.y * sa, -bp.x * sa + bp.y * ca);
        // Its shadow on the concrete.
        vec2 sl = bl + vec2(0.03, -0.035);
        col *= 1.0 - 0.38 * smoothstep(0.02, -0.02, length(vec2(max(abs(sl.x) - 0.2, 0.0), sl.y)) - 0.085);
        float deck = length(vec2(max(abs(bl.x) - 0.2, 0.0), bl.y)) - 0.075;
        if (deck < 0.01) {
          vec3 belly = srgb(vec3(0.86, 0.67, 0.26)) * (0.92 + 0.1 * noise(bl * 30.0));
          // A star on it, and a band across each end.
          float sr = length(bl);
          float sk = abs(fract(atan(bl.y, bl.x) * 5.0 / 6.2832) - 0.5) * 2.0;
          belly = mix(belly, srgb(vec3(0.95, 0.91, 0.82)), smoothstep(0.005, -0.005, sr - 0.06 * (0.46 + 0.54 * pow(sk, 1.6))));
          belly = mix(belly, srgb(vec3(0.85, 0.5, 0.42)), smoothstep(0.215, 0.225, abs(bl.x)));
          col = mix(col, belly, smoothstep(0.01, 0.0, deck));
          // The trucks.
          col = mix(col, uC * 0.72, smoothstep(0.022, 0.016, abs(abs(bl.x) - 0.15)) * smoothstep(0.1, 0.09, abs(bl.y)));
        }
        // The wheels, standing out either side of the deck.
        vec2 wl = vec2(abs(bl.x) - 0.15, abs(bl.y) - 0.095);
        float wheel = length(wl);
        col = mix(col, srgb(vec3(0.95, 0.92, 0.85)) * (0.75 + 0.25 * smoothstep(0.012, 0.03, wheel)), smoothstep(0.038, 0.03, wheel));
      }
    }
    return col;
  #elif MODE == 26
    // The bottom of the ball return. Dark rubber matting; down the
    // middle two chrome rails with steel rollers between them, each
    // with a mark that comes round as it turns, running on into the
    // dark of the tunnel in the far side; and a ball waiting on the
    // rollers. The ball is followed as a real round one, so that it
    // leans as the camera does: marbled, glossy, its three holes up.
    const float RB = 0.3;
    vec3 bc = vec3(0.0, -uDepth + RB + 0.05, 0.26);
    float ax = abs(q.x);
    vec3 col = uB * (0.42 + 0.12 * noise(q * 26.0)) * (0.88 + 0.12 * step(0.5, fract(q.y * 11.0)));
    // The rollers.
    float rz = q.y / 0.2;
    float rf = fract(rz) - 0.5;
    float rid = floor(rz);
    float barrel = sqrt(max(1.0 - rf * rf * 5.2, 0.0));
    vec3 steel = uC * (0.18 + 0.6 * barrel);
    steel += vec3(0.2) * smoothstep(0.09, 0.0, abs(rf + 0.1)) * barrel;
    float rnd = fract(t * 0.16 + hash(vec2(rid, 7.0)));
    float mark = smoothstep(0.07, 0.03, abs(rf - (rnd - 0.5) * 0.8)) * smoothstep(0.2, 0.16, abs(ax - 0.22));
    steel *= 1.0 - 0.4 * mark * smoothstep(0.5, 0.3, abs(rnd - 0.5));
    col = mix(col, steel, smoothstep(0.47, 0.44, ax));
    // The rails the rollers turn in.
    float rail = smoothstep(0.065, 0.045, abs(ax - 0.52));
    col = mix(col, uC * (0.5 + 0.55 * smoothstep(0.03, 0.0, abs(ax - 0.532))), rail);
    // The ball's shadow on the rollers, on the side away from the lamp.
    vec2 sh = q - bc.xz - vec2(-0.1, -0.12);
    col *= 1.0 - 0.55 * smoothstep(RB * 1.15, RB * 0.6, length(sh));
    // Dark where the track goes in under the far side, into the tunnel.
    col *= 0.3 + 0.7 * smoothstep(-1.0, -0.5, q.y);
    // The ball.
    vec3 bp = vec3(q.x, -uDepth, q.y);
    vec3 oc = bp - bc;
    float bb = dot(oc, rd);
    float disc = bb * bb - (dot(oc, oc) - RB * RB);
    if (disc > 0.0) {
      vec3 hp = bp - rd * (bb + sqrt(disc));
      vec3 n = (hp - bc) / RB;
      vec3 l = normalize(vec3(0.42, 0.75, 0.52));
      float swirl = sin(n.x * 5.0 + sin(n.z * 4.0 + 1.0) * 1.8 + n.y * 3.0);
      vec3 ballc = mix(uA, uA * 1.45 + 0.06, smoothstep(0.4, 0.85, swirl));
      ballc = mix(ballc, uA * 0.55, smoothstep(-0.6, -0.9, swirl));
      ballc *= 0.3 + 0.8 * max(dot(n, l), 0.0);
      // Its holes are turned a little away from the lamp, so the glint does not lie in them.
      float hole = max(max(dot(n, normalize(vec3(-0.5, 0.8, 0.22))), dot(n, normalize(vec3(-0.14, 0.92, 0.3)))), dot(n, normalize(vec3(-0.36, 0.7, 0.6))) + 0.0015);
      ballc = mix(ballc, vec3(0.012), smoothstep(0.9835, 0.988, hole));
      ballc += vec3(0.7) * pow(max(dot(reflect(rd, n), l), 0.0), 38.0);
      ballc += vec3(0.08) * pow(1.0 - max(dot(n, -rd), 0.0), 3.0);
      col = mix(col, ballc, smoothstep(0.0, 0.006, disc));
    }
    return col;
  #elif MODE == 31
    // The bottom of the dig. Wet earth, every clod its own brown; a
    // blue water main lying across it with a collar where two lengths
    // join; a clay drain crossing under the main, toward the player;
    // and in the low corner a puddle. The puddle moves: the sky lies on
    // it in slow glints, and a drip from the main rings it, one ring
    // going out as the next begins.
    vec2 st = cells(q * 6.0 + 4.7, 0.0);
    vec3 col = uB * (0.8 + 0.3 * st.y) * (0.86 + 0.14 * smoothstep(0.0, 0.3, st.x));
    col *= 0.72 + 0.5 * fbm(q * 3.4 + 9.0);
    col = mix(col, uB * 1.5 + 0.02, 0.5 * smoothstep(0.62, 0.8, noise(q * 21.0)));
    // The puddle: its edge wanders, the earth is dark and wet for a hand round it.
    vec2 pc = q - vec2(-0.34, 0.36);
    float pr = length(pc * vec2(0.82, 1.1)) - (0.36 + 0.07 * noise(q * 5.0 + 2.0) + 0.05 * sin(atan(pc.y, pc.x) * 3.0 + 1.0));
    col = mix(col, uB * 0.42, smoothstep(0.14, 0.0, pr) * 0.75);
    float glint = noise(q * 5.5 + vec2(t * 0.1, -t * 0.07) + 1.6 * noise(q * 2.4 + t * 0.06));
    vec3 water = mix(uA * 0.62, uA * 1.2 + 0.05, smoothstep(0.38, 0.82, glint));
    for (int i = 0; i < 2; i++) {
      float ph = fract(t * 0.3 + float(i) * 0.5);
      float rr = abs(length(pc - vec2(0.05, -0.04)) - ph * 0.36);
      water += vec3(0.16) * smoothstep(0.022, 0.0, rr) * (1.0 - ph) * (1.0 - ph);
    }
    water = mix(water, uB * 0.6, smoothstep(-0.06, 0.0, pr) * 0.6);
    col = mix(col, water, smoothstep(0.012, -0.012, pr));
    // The clay drain, running toward the player, under the main.
    float dx2 = (q.x - 0.44) / 0.095;
    col *= 1.0 - 0.45 * smoothstep(1.6, 0.9, abs((q.x - 0.38) / 0.095));
    if (abs(dx2) < 1.0) {
      float round2 = sqrt(1.0 - dx2 * dx2);
      vec3 clay = srgb(vec3(0.62, 0.37, 0.25)) * (0.4 + 0.75 * round2) * (0.92 + 0.14 * noise(vec2(q.y * 20.0, 3.0)));
      clay += vec3(0.1) * smoothstep(0.25, 0.0, abs(dx2 - 0.35));
      clay *= 1.0 - 0.3 * smoothstep(0.035, 0.015, abs(fract(q.y * 1.7 + 0.2) - 0.5) * 0.59);
      col = clay;
    }
    // The water main, lying across, over the drain: its shadow first, then the pipe, then the collar.
    float pz = (q.y + 0.38);
    col *= 1.0 - 0.5 * smoothstep(0.26, 0.12, abs(pz - 0.07));
    float collar = smoothstep(0.085, 0.07, abs(q.x + 0.1));
    float pradius = 0.15 + 0.03 * collar;
    float dz2 = pz / pradius;
    if (abs(dz2) < 1.0) {
      float round1 = sqrt(1.0 - dz2 * dz2);
      vec3 pipe = srgb(vec3(0.24, 0.47, 0.55)) * (0.36 + 0.8 * round1);
      pipe = mix(pipe, pipe * 0.72, collar);
      pipe += vec3(0.14) * smoothstep(0.22, 0.0, abs(dz2 + 0.38));
      // Bolts round the collar, and a bead of water under the joint.
      pipe = mix(pipe, srgb(vec3(0.62, 0.66, 0.7)), collar * smoothstep(0.3, 0.2, abs(fract(dz2 * 1.6 + 0.5) - 0.5)) * step(0.055, abs(q.x + 0.1)));
      col = pipe;
    }
    return col;
  #elif MODE == 29
    // Dark water under the ice, and it moves: slow swells cross it two
    // ways, the lamps lie on it as broken glints that slide with the
    // swell, the blue of the sawn sides comes up off its edge, and three
    // chips of ice drift on it, turning.
    // (Each chip keeps to its own part of the hole: they drift a
    // little way and never run into one another.)
    vec2 w = q * 3.0 + vec2(t * 0.22, -t * 0.16);
    float n1 = noise(w + 2.0 * noise(w * 0.7 - t * 0.1));
    float n2 = noise(q * 7.0 - vec2(t * 0.3, t * 0.21) + n1 * 1.5);
    float swell = n1 * 0.65 + n2 * 0.35;
    vec3 col = mix(uB, uA, 0.12 + smoothstep(0.25, 0.9, swell) * 0.8);
    float crest = smoothstep(0.03, 0.0, abs(swell - 0.6)) + 0.5 * smoothstep(0.02, 0.0, abs(swell - 0.42));
    col += uC * crest * 0.22 * (0.3 + 0.7 * n2);
    float e = uHalf - max(abs(q.x), abs(q.y));
    col = mix(col, mix(uA, uC, 0.35), smoothstep(0.32, 0.0, e) * 0.5);
    for (int i = 0; i < 3; i++) {
      float fi = float(i);
      vec2 at = vec2(sin(fi * 2.4 + 0.7) * 0.52 + 0.06 * sin(t * 0.4 + fi), cos(fi * 2.6 + 0.3) * 0.5 + 0.06 * cos(t * 0.33 + fi * 2.0));
      vec2 lp = q - at;
      float a = t * 0.15 * (fi - 1.0) + fi * 1.3;
      lp = mat2(cos(a), -sin(a), sin(a), cos(a)) * lp;
      float size = 0.12 + 0.04 * fi;
      float sd = max(abs(lp.x) * (1.0 + 0.3 * fi) + lp.y * 0.32, abs(lp.y) + lp.x * 0.18) - size;
      float chip = smoothstep(0.012, -0.012, sd);
      vec3 ice = mix(uA, uC, 0.72) * (0.8 + 0.3 * smoothstep(-size, 0.0, sd)) * (0.94 + 0.1 * noise(lp * 30.0));
      col *= 1.0 - 0.4 * smoothstep(0.07, 0.0, sd) * (1.0 - chip);
      col = mix(col, ice, chip);
    }
    return col;
  #else
    return liquid(q, t);
  #endif
  }

  #if MODE == 27
  // The Arcade's token chute: a hopper. Four sides of brushed steel
  // slope in from the edge of the hole to a dark slot along the bottom;
  // the two long sides are the shallow ones. Each side is a real plane
  // the ray is followed to, so the hopper leans as the camera does.
  // A token on its edge is going down the slot, tokens and a ticket lie
  // on the slopes, and one token slides down the near side and tips in.
  // (uA the steel, uB the dark of the slot, uC the gold of the tokens.)
  vec3 hopperToken(vec3 col, vec3 h, vec3 at, float r, vec3 n, vec3 l) {
    float d = length(h - at);
    if (d > r) return col;
    vec3 gold = uC * (0.5 + 0.62 * max(dot(n, l), 0.0));
    gold *= 1.0 - 0.3 * smoothstep(0.62, 0.7, d / r) * smoothstep(0.92, 0.84, d / r);
    vec2 q = (h - at).xz / r;
    gold *= 1.0 - 0.3 * smoothstep(0.36, 0.3, abs(q.x) + abs(q.y));
    return mix(col, gold, smoothstep(r, r * 0.93, d));
  }
  vec3 hopper(vec2 p, vec3 rd, float t) {
    const float SX = 0.36;
    const float SZ = 0.075;
    float D = uDepth;
    float kx = D / (uHalf - SX);
    float kz = D / (uHalf - SZ);
    float best = -D / min(rd.y, -0.001);
    float face = 4.0;
    float den = rd.y - kx * rd.x;
    float s = -kx * (uHalf - p.x) / den;
    if (den < 0.0 && s < best) { best = s; face = 0.0; }
    den = rd.y + kx * rd.x;
    s = -kx * (uHalf + p.x) / den;
    if (den < 0.0 && s < best) { best = s; face = 1.0; }
    den = rd.y - kz * rd.z;
    s = -kz * (uHalf - p.y) / den;
    if (den < 0.0 && s < best) { best = s; face = 2.0; }
    den = rd.y + kz * rd.z;
    s = -kz * (uHalf + p.y) / den;
    if (den < 0.0 && s < best) { best = s; face = 3.0; }
    vec3 h = vec3(p.x, 0.0, p.y) + rd * best;
    float depth = clamp(-h.y / D, 0.0, 1.0);
    vec3 l = normalize(vec3(0.42, 0.75, 0.52));
    if (face > 3.5) {
      // The slot: dark, a lip of steel round it, and a token on its edge half way down it.
      float edge = min(SX - abs(h.x), SZ - abs(h.z));
      vec3 col = mix(uA * 0.55, uB * 0.6, smoothstep(0.0, 0.022, edge));
      float coin = step(abs(h.x - 0.08), 0.07) * step(abs(h.z + 0.012), 0.016);
      col = mix(col, uC * 0.85, coin);
      return col;
    }
    vec3 n;
    float across;
    if (face < 0.5) { n = normalize(vec3(-kx, 1.0, 0.0)); across = h.z; }
    else if (face < 1.5) { n = normalize(vec3(kx, 1.0, 0.0)); across = h.z; }
    else if (face < 2.5) { n = normalize(vec3(0.0, 1.0, -kz)); across = h.x; }
    else { n = normalize(vec3(0.0, 1.0, kz)); across = h.x; }
    // Brushed down the slope: fine streaks, long the way the tokens slide.
    float streak = noise(vec2(across * 70.0 + face * 13.0, depth * 2.6));
    float coarse = noise(vec2(across * 9.0 + face * 5.0, depth * 1.3 + 4.0));
    float lit = 0.3 + 0.62 * max(dot(n, l), 0.0);
    vec3 col = uA * lit * (0.8 + 0.24 * streak + 0.1 * coarse);
    // The lamp lying along each side in one soft band, broken up by the brushing.
    float sheen = pow(max(dot(reflect(rd, n), l), 0.0), 9.0);
    col += vec3(0.2) * sheen * (0.5 + 0.7 * streak);
    // Darker toward the slot, and a dark line where two sides meet.
    col *= 1.0 - 0.5 * depth * depth;
    float a = kx * (uHalf - abs(h.x));
    float b = kz * (uHalf - abs(h.z));
    col *= 1.0 - 0.4 * smoothstep(0.03, 0.0, abs(a - b)) * step(a, D + 0.01) * step(b, D + 0.01);
    // The rolled lip along the top of each side.
    col = mix(col, uA * (0.62 + 0.5 * max(dot(n, l), 0.0)) + 0.04, smoothstep(0.07, 0.03, depth));
    // What lies on the slopes. Each thing is on one side, and is a real disc in that side's own plane.
    if (face > 1.5 && face < 2.5) {
      // The near long side: two tokens lying, and one sliding down and tipping into the slot.
      col = hopperToken(col, h, vec3(-0.52, -kz * (uHalf - 0.72), 0.72), 0.085, n, l);
      col = hopperToken(col, h, vec3(0.6, -kz * (uHalf - 0.5), 0.5), 0.085, n, l);
      float k = fract(t * 0.09);
      float z = mix(uHalf - 0.1, SZ + 0.05, k * k);
      float r = 0.085 * smoothstep(0.0, 0.07, k) * (1.0 - smoothstep(0.9, 1.0, k));
      col = hopperToken(col, h, vec3(0.1, -kz * (uHalf - z), z), r, n, l);
    } else if (face > 2.5) {
      // The far long side: a token, and a ticket lying across the slope.
      col = hopperToken(col, h, vec3(0.38, -kz * (uHalf - 0.6), -0.6), 0.085, n, l);
      vec2 tk = vec2(h.x + 0.36, (h.z + 0.52) * sqrt(1.0 + kz * kz));
      tk = vec2(tk.x * 0.94 - tk.y * 0.34, tk.x * 0.34 + tk.y * 0.94);
      float on = step(abs(tk.x), 0.13) * step(abs(tk.y), 0.07);
      vec3 paper = srgb(vec3(0.89, 0.75, 0.47)) * (0.5 + 0.6 * max(dot(n, l), 0.0));
      paper *= 1.0 - 0.3 * step(abs(tk.x) + abs(tk.y), 0.045);
      paper *= 1.0 - 0.25 * step(0.105, abs(tk.x));
      col = mix(col, paper, on);
    } else if (face < 0.5) {
      col = hopperToken(col, h, vec3(0.74, -kx * (uHalf - 0.74), 0.3), 0.085, n, l);
    } else {
      col = hopperToken(col, h, vec3(-0.66, -kx * (uHalf - 0.66), -0.34), 0.085, n, l);
    }
    return col;
  }
  #endif

  void main() {
    vec2 p = vWorld.xz - vCenter.xz;
    vec3 rd = normalize(vWorld - cameraPosition);
    float dy = max(-rd.y, 0.001);
    float t = uTime;

    vec3 col;
    #if MODE == 27
    // The token chute is a hopper, not a shaft with a floor: it is followed to its own four sides.
    col = hopper(p, rd, t);
    #else
    // Where does the ray leave the shaft: through a wall, or the bottom?
    float tb = uDepth / dy;
    float tx = abs(rd.x) > 1e-4 ? ((rd.x > 0.0 ? uHalf : -uHalf) - p.x) / rd.x : 1e4;
    float tz = abs(rd.z) > 1e-4 ? ((rd.z > 0.0 ? uHalf : -uHalf) - p.y) / rd.z : 1e4;
    float tw = min(tx, tz);
    vec3 h = vec3(p.x, 0.0, p.y) + rd * min(tw, tb);
    float d = clamp(-h.y / uDepth, 0.0, 1.0);

    if (tw < tb) {
      vec2 n = tx < tz ? vec2(-sign(rd.x), 0.0) : vec2(0.0, -sign(rd.z));
      float u = tx < tz ? h.z : h.x;
      col = wallColor(u, h.y, d, n);
    } else {
      col = bottomColor(h.xz, rd, dy, t);
    #if MODE != 2
      // Soft shadow where the bottom meets the walls.
      float edge = uHalf - max(abs(h.x), abs(h.z));
      col *= 0.6 + 0.4 * smoothstep(0.0, 0.25, edge);
    #endif
    }
    #endif

    gl_FragColor = vec4(col, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

/** How far below the floor each kind of pit's bottom (or lip) sits. */
const DEPTHS: Record<PitMode, number> = {
  stars: 0.42,
  chasm: 2.2,
  skyGap: 0.32,
  crater: 0.5,
  lava: 0.1,
  quicksand: 0.07,
  mud: 0.08,
  chocolate: 0.1,
  whirlpool: 0.12,
  ice: 0.05,
  skylight: 1.5,
  cargo: 0.5,
  toyBox: 0.75,
  tar: 0.08,
  well: 1.1,
  coins: 0.85,
  burrow: 0.8,
  trapDoor: 1.15,
  treeHatch: 1.5,
  pothole: 0.6,
  golfCup: 0.13,
  batter: 0.14,
  trackBed: 0.36,
  miniBowl: 0.05,
  ballReturn: 0.75,
  tokenChute: 0.5,
  iceCut: 0.55,
  dig: 0.95,
};

/**
 * A pit's material. `a`, `b` and `c` mean different things per mode but
 * always come from the board's own palette (its `look.pit` colours):
 * roughly surface, depths, and the bright edge or glow.
 */
export function createPitMaterial(
  mode: PitMode,
  colors: { a: string; b: string; c: string },
  half: number,
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    defines: { MODE: PIT_MODES[mode] },
    uniforms: {
      uTime: { value: 0 },
      uA: { value: new THREE.Color(colors.a) },
      uB: { value: new THREE.Color(colors.b) },
      uC: { value: new THREE.Color(colors.c) },
      uDepth: { value: DEPTHS[mode] },
      uHalf: { value: half },
    },
  });
}
