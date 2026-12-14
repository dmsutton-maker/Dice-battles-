import * as THREE from 'three';

/*
  The Swimming Pool's own water (coin shop, 14 Dec 2026).

  The game's shared water (water.tsx) is a pond's: broad swells and a
  net of white light a third of a unit across. On a pool two units
  wide, beside a coping of pale stone, that net was the lightest and
  busiest thing on the screen and hid the pool under it. A swimming
  pool is the other way about: the water is CLEAR, and what a diver
  sees from the board is the bottom through it. So this board lays a
  surface of its own over its three pieces of water (the two lap
  pools, the hot tub, the paddling pool by the pads), and the shared
  shader is left exactly as it was for everybody else.

  One fragment shader, the whole of it worked out per pixel from where
  the pixel is in the pool:

  - the BOTTOM, seen through moving water: small square tiles with a
    pale joint, every one a shade of its own, and the dark lane lines
    of a lap pool with a T at each end. The water bends the light, so
    the whole bottom wobbles a little, the lane lines with it;
  - DEPTH: sunlit aqua over the shallow edge, going down to a deep
    cobalt-teal toward the middle, and a darker band right at the
    wall where the tiled side shows through. In the hot tub the
    shallow part is the bench round its sides;
  - the SUN on the bottom: a fine net of light a third the size of
    the shared one and a quarter as strong, a pale aqua and never
    white, breathing in broad patches so that it is not one even
    mesh;
  - the SURFACE: slow broad bands of lighter water where it tilts to
    the sky, and a thin bright line where it laps the kerb;
  - in the hot tub, the JETS: three patches of white water that
    churn and never settle.

  Time comes from the scene's one clock: the material goes in LIVE
  (water.tsx) wherever it is mounted, and holds still without one.
  Pure three.js, no texture: it ships over the air.
*/

/** The three colors of the water: over the shallow edge, in the deep middle, and the net of sun on the bottom. */
export interface PoolWaterLook {
  shallow: string;
  deep: string;
  light: string;
}

/** What the pools' water looks like: a sunlit aqua going down to a deep blue green. Neither pale nor the board's cobalt. */
export const POOL_WATER: PoolWaterLook = { shallow: '#34aac6', deep: '#0e6a9a', light: '#b6ecf4' };
/** The hot tub's: a shade warmer and greener, so that it is not a piece of the lap pools. */
export const TUB_WATER: PoolWaterLook = { shallow: '#3fb2bc', deep: '#147496', light: '#c2f0f2' };

/** How big a tile of the bottom is, in world units, and how strong the net of sun on it is at its strongest (0..1). */
export const BOTTOM_TILE = 0.205;
export const SUN_NET = 0.2;

const VERTEX = `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const FRAGMENT = `
  uniform float uTime;
  uniform vec3 uShallow;
  uniform vec3 uDeep;
  uniform vec3 uLight;
  uniform vec2 uSize;
  uniform float uRound;
  uniform float uTub;
  uniform vec2 uLanes;
  uniform float uFlow;
  varying vec2 vUv;

  vec2 hash2(vec2 p) {
    p = vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)));
    return fract(sin(p) * 43758.5453);
  }
  float hash1(vec2 p) {
    return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453);
  }

  // The distance to the nearest edge between drifting cells: thin lines of light, as the sun draws on the bottom of a pool.
  float cells(vec2 p, float t) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    float d1 = 8.0;
    float d2 = 8.0;
    for (int y = -1; y <= 1; y++) {
      for (int x = -1; x <= 1; x++) {
        vec2 g = vec2(float(x), float(y));
        vec2 o = 0.5 + 0.3 * sin(t + 6.2831 * hash2(i + g));
        vec2 r = g + o - f;
        float d = dot(r, r);
        if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) { d2 = d; }
      }
    }
    return sqrt(d2) - sqrt(d1);
  }

  void main() {
    // World units, the origin at the middle of the water.
    vec2 p = (vUv - 0.5) * uSize;
    float t = uTime;

    // How far in from the edge this is.
    float edge;
    if (uRound > 0.5) {
      edge = 0.5 * min(uSize.x, uSize.y) - length(p);
    } else {
      edge = min(0.5 * uSize.x - abs(p.x), 0.5 * uSize.y - abs(p.y));
    }

    // The water bends the light: everything on the bottom is seen a little to one side of where it is, and that side keeps changing.
    vec2 bend = vec2(
      sin(p.y * 5.3 + t * 1.25) + 0.6 * sin(p.x * 8.1 - t * 0.9 + p.y * 2.3),
      sin(p.x * 4.7 - t * 1.05) + 0.6 * sin(p.y * 7.3 + t * 0.8 + p.x * 1.9)
    );
    vec2 b = p + bend * 0.016;

    // Depth: shallow at the edge, deep toward the middle. The hot tub's bench is a step, not a slope.
    float deep;
    if (uTub > 0.5) {
      float be = min(0.5 * uSize.x - abs(b.x), 0.5 * uSize.y - abs(b.y));
      deep = 0.18 + 0.62 * smoothstep(0.27, 0.31, be) + 0.2 * smoothstep(0.3, 0.75, be);
    } else {
      deep = 1.0 - pow(1.0 - clamp(edge / 0.8, 0.0, 1.0), 2.2);
      // A lap pool is deeper at its far end.
      deep *= 0.82 + 0.18 * vUv.y;
    }
    vec3 color = mix(uShallow, uDeep, deep);

    // The bottom: small tiles, each a shade of its own, and the joint between them.
    vec2 tq = b / ${BOTTOM_TILE.toFixed(3)};
    vec2 ti = floor(tq);
    vec2 tf = fract(tq);
    float tone = hash1(ti);
    color *= 0.91 + 0.18 * tone;
    float joint = min(min(tf.x, 1.0 - tf.x), min(tf.y, 1.0 - tf.y));
    float grout = 1.0 - smoothstep(0.03, 0.11, joint);
    color = mix(color, color * 1.3 + 0.025, grout * (0.75 - 0.3 * deep));

    // A lap pool's lane lines: a dark line down each lane and a T across each end of it.
    if (uLanes.x > -90.0) {
      float halfLong = 0.5 * uSize.y - 0.65;
      for (int k = 0; k < 2; k++) {
        float lx = k == 0 ? uLanes.x : uLanes.y;
        float line = (1.0 - smoothstep(0.05, 0.075, abs(b.x - lx))) * (1.0 - smoothstep(halfLong, halfLong + 0.02, abs(b.y)));
        float bar = (1.0 - smoothstep(0.2, 0.225, abs(b.x - lx))) * (1.0 - smoothstep(0.05, 0.075, abs(abs(b.y) - halfLong)));
        color = mix(color, vec3(0.035, 0.12, 0.32), max(line, bar) * 0.8);
      }
    }

    // The tiled side showing through at the wall: a darker band, and the foot of it darker still.
    color *= 1.0 - 0.3 * (1.0 - smoothstep(0.03, 0.13, edge));

    // The sun on the bottom: a fine net of light, two layers drifting different ways, breathing in broad patches.
    vec2 q = p + vec2(0.0, uFlow * t);
    vec2 wq = q + 0.05 * vec2(sin(q.y * 3.1 + t * 1.3), sin(q.x * 2.7 - t * 1.1));
    float fine = 1.0 - smoothstep(0.0, 0.085, cells(wq * 5.6, t * 0.9));
    float finer = 1.0 - smoothstep(0.0, 0.1, cells(wq * 8.9 + vec2(t * 0.13, -t * 0.09) + 7.0, t * 1.2));
    float patch_ = 0.5 + 0.25 * sin(q.x * 1.9 + t * 0.5 + sin(q.y * 1.3 - t * 0.35)) + 0.25 * sin(q.y * 1.5 - t * 0.42 + q.x * 0.7);
    float net = (fine * 0.72 + finer * 0.4) * (0.35 + 0.65 * patch_);
    color = mix(color, uLight, clamp(net, 0.0, 1.0) * ${SUN_NET.toFixed(2)} * (1.0 - 0.3 * deep));

    // The surface: slow broad bands where it tilts toward the sky.
    float swell = sin(q.x * 2.3 + q.y * 1.1 + t * 0.7) * sin(q.y * 1.7 - q.x * 0.6 - t * 0.55);
    color += vec3(0.05, 0.075, 0.08) * smoothstep(0.25, 0.95, swell);
    color *= 0.96 + 0.04 * sin(q.y * 3.3 + t * 0.9);

    // The hot tub's jets: white water that churns and never settles.
    if (uTub > 0.5) {
      float churn = 0.0;
      for (int k = 0; k < 3; k++) {
        vec2 jet = k == 0 ? vec2(0.42, -0.38) : k == 1 ? vec2(-0.1, 0.2) : vec2(0.5, 0.45);
        vec2 dj = p - jet + 0.03 * vec2(sin(t * 2.1 + float(k) * 2.0), cos(t * 1.7 + float(k)));
        float ang = atan(dj.y, dj.x);
        // Not a disc: the edge of the boil comes and goes all the way round it.
        float d = length(dj) * (1.0 + 0.12 * sin(ang * 5.0 + t * 1.9 + float(k)) + 0.07 * sin(ang * 9.0 - t * 2.6));
        float boil = 0.5 + 0.5 * sin(d * 38.0 - t * 4.5 + float(k) * 1.7);
        churn = max(churn, (1.0 - smoothstep(0.05, 0.24, d)) * (0.3 + 0.7 * boil));
      }
      color = mix(color, uLight, churn * 0.42);
    }

    // Where the water laps the kerb: a thin bright line, coming and going.
    float lap = 0.022 + 0.01 * sin(t * 1.6 + (p.x + p.y) * 7.0);
    color = mix(color, uLight, (1.0 - smoothstep(lap * 0.4, lap, edge)) * 0.7);

    gl_FragColor = vec4(color, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

/**
 * A piece of the pool's water, `size` world units across and along
 * (a round one is `size[0]` across). `lanes`: where a lap pool's two
 * lane lines are, across the pool from its middle; `tub`: the hot
 * tub, with its bench and its jets; `flow`: how fast the net of sun
 * drifts along the pool, in units a second.
 *
 * Whoever makes one puts it in LIVE (water.tsx) while it is mounted
 * and disposes of it afterwards.
 */
export function createPoolWaterMaterial(
  look: PoolWaterLook,
  size: [number, number],
  opts: { round?: boolean; tub?: boolean; lanes?: [number, number]; flow?: number } = {},
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    uniforms: {
      uTime: { value: 0 },
      uShallow: { value: new THREE.Color(look.shallow) },
      uDeep: { value: new THREE.Color(look.deep) },
      uLight: { value: new THREE.Color(look.light) },
      uSize: { value: new THREE.Vector2(size[0], size[1]) },
      uRound: { value: opts.round ? 1 : 0 },
      uTub: { value: opts.tub ? 1 : 0 },
      uLanes: { value: new THREE.Vector2(opts.lanes ? opts.lanes[0] : -99, opts.lanes ? opts.lanes[1] : -99) },
      uFlow: { value: opts.flow ?? 0 },
    },
  });
}
