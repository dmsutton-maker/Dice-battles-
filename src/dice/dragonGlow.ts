import * as THREE from 'three';
import { cachedTexture, paintNow, RowPainting, rowJob } from '../arena/textureCache';
import type { SceneryTick } from '../arena/sceneryClock';
import { TUNING } from '../game/tuning';
import { createDieFaceTextures, cubeNoise, dieFaceSampler, FACE_FRAMES, sheetToCube, STICKER_FRACTION } from './patterns';
import { dragonCorner, dragonLight, dragonRidgeAt, dragonScaleAt, dragonTeal } from './paintDragon';

/**
 * The Dragon dice, shimmering: scales that shift between emerald and
 * teal as a die turns, and one shimmer that ripples over them from
 * corner to corner where it lands. Season "Shield & Scale"
 * (docs/seasons-3-to-8.md), built 13 Dec 2026.
 *
 * The shell is painted once (paintDragon.ts): a hide of overlapping
 * scales, each somewhere between emerald and teal. Repainting it every
 * frame to move the sheen would cost more than the rest of the board
 * together, so this is the Circuit Board's trick (circuitPulse.ts):
 * paint once, let the GPU do the lighting.
 *
 * What is painted once is a SCALE MAP of each side: for every texel,
 * how far from one corner of the die to the opposite one the SCALE it
 * belongs to lies, that scale's own place in the shimmer, how much of
 * the light the texel takes (its keel and tip do, its seam does not),
 * and whether it is hide at all. The first two are the same for every
 * texel of a scale, so a scale changes colour as one thing, which is
 * what makes it a scale. The map agrees on both sides of every edge of
 * the die for the same reason the paint does: both come from
 * `dragonScaleAt`.
 *
 * THE COLOUR TURNS WITH THE DIE. This is the one shell in the game
 * whose colour depends on the angle it is seen from: the shader is
 * handed how squarely each bit of the shell faces the camera (the
 * angle between its own outward direction and the line to the eye,
 * worked out per corner of the mesh from what three.js already gives
 * every shader), and that angle, with the scale's own offset, says
 * where between emerald and teal it sits. So the side that faces you
 * is one colour and the side that leans away another, the rounded
 * edges run through the colours between, and as a die tumbles every
 * side changes: an iridescent hide, with nothing moved by a clock but
 * a slow drift that keeps a die at rest faintly alive.
 *
 * THE RIPPLE is one band of light that crosses the die once, from one
 * corner to the opposite one, lifting each scale pale as it passes.
 * One ripple a throw: a second die coming down while it runs only
 * winds it back a little and does not start it again. It lifts the
 * scales toward a pale mint and is over in under a second: no strobe,
 * nothing flashes. The game is for five-year-olds.
 *
 * The six colour stickers are separate pieces floating above the shell
 * (DieMesh), so none of this can reach them, and the map is empty
 * under them, on the rim round them and on the ivory ridge besides.
 *
 * Looks only. Nothing here reaches the physics or the settle rule.
 */

const T = TUNING.dragon;
const SIZE = 64;

/** What the shader reads each frame. Shared by both dice. */
export const DRAGON_TURN = { value: 0 };
export const DRAGON_RIPPLE = { value: 0 };
/** How hard the dice are rolling, 0 to 1: what quickens the drift of the sheen. */
export const DRAGON_ROLL = { value: 0 };

/**
 * Which way a scale leans, -1 (emerald) to 1 (teal): `facing` is how
 * squarely it faces the eye (1 straight on, 0 edge on), `own` the
 * scale's own place in the shimmer (0..1, from the map), `turn` the
 * drifting clock, in radians. The shader does the same sum.
 */
export function dragonHueAt(facing: number, own: number, turn: number): number {
  return Math.sin(facing * T.viewTurn + own * T.ownTurn + turn);
}

/**
 * Where the ripple of a landing is, in the map's corner-to-corner
 * measure, while it has `ripple` left to run (1 the moment a die
 * lands, 0 when it is over): it starts a band's width before the first
 * corner and ends a band's width past the last, so no scale is caught
 * alight at either end.
 */
export function dragonRippleFront(ripple: number): number {
  return (1 - ripple) * (1 + 3 * T.rippleWidth) - 1.5 * T.rippleWidth;
}

/** How brightly the ripple lifts a scale `corner` of the way across the die, 0 to 1. The shader does the same. */
export function dragonRippleAt(ripple: number, corner: number): number {
  if (ripple <= 0) return 0;
  const off = (corner - dragonRippleFront(ripple)) / T.rippleWidth;
  return Math.exp(-off * off);
}

let lastSeconds = NaN;
let rolling = false;

/**
 * Works out the frame's numbers. Registered by DieMesh while a Dragon
 * die is out. Allocates nothing: it only writes numbers.
 */
export const DRAGON_TICK: SceneryTick = (seconds) => {
  // A jump (the first frame, the board starting again after a menu)
  // counts as no time at all.
  const dt = Number.isNaN(lastSeconds) ? 0 : Math.min(0.1, Math.max(0, seconds - lastSeconds));
  lastSeconds = seconds;
  // The drift quickens while a die says it is rolling and slows when
  // none has said so since the last frame: an effect that is thrown
  // away mid-roll cannot leave the scales racing for ever.
  DRAGON_ROLL.value = rolling
    ? Math.min(1, DRAGON_ROLL.value + dt / T.riseSeconds)
    : Math.max(0, DRAGON_ROLL.value - dt / T.calmSeconds);
  rolling = false;
  // Kept inside one turn, so the number never grows too big to be exact.
  DRAGON_TURN.value = (DRAGON_TURN.value + dt * (T.restTurn + T.rollTurn * DRAGON_ROLL.value)) % (Math.PI * 2);
  if (DRAGON_RIPPLE.value > 0) DRAGON_RIPPLE.value = Math.max(0, DRAGON_RIPPLE.value - dt / T.rippleSeconds);
};

/** A die is tumbling this frame: the sheen drifts faster. Said every frame it is true. */
export function dragonRolling(): void {
  rolling = true;
}

/**
 * A die has just come down. The first of a throw sets the ripple off,
 * from one corner to the opposite one. Another die coming down in the
 * same throw only winds what is left of it back to `rippleJoin`, so
 * the second die has most of a ripple too: one ripple a throw.
 */
export function dragonLanded(first = true): void {
  DRAGON_RIPPLE.value = first ? 1 : Math.max(DRAGON_RIPPLE.value, T.rippleJoin);
}

/**
 * The scale map of one side, as a texture: how far from corner to
 * corner its scale lies in red, the scale's own place in the shimmer
 * in green, how much light the texel takes in blue, and how much it
 * is hide in alpha. Cut from the die exactly as the paint is
 * (dieFaceSampler), so it lines up with the paint texel for texel.
 */
export function dragonGlowTexture(face: number): THREE.Texture {
  return cachedTexture(`die:dragon-glow:${face}`, () => paintNow(dragonGlowPainting(face)));
}

/** The same map a row at a time, for the warm-up (warmPreviews.ts). */
export function dragonGlowJob(face: number): { step(): boolean } | null {
  return rowJob(`die:dragon-glow:${face}`, () => dragonGlowPainting(face));
}

function dragonGlowPainting(face: number): RowPainting {
  const data = new Uint8Array(SIZE * SIZE * 4);
  const at = dieFaceSampler((sx, sy) => sheetToCube(sx, sy), face);
  const F = FACE_FRAMES[face];
  const rim = STICKER_FRACTION * SIZE * 1.24;
  return {
    rows: SIZE,
    row(y) {
      for (let x = 0; x < SIZE; x++) {
        const P = at(x, y);
        const scale = dragonScaleAt(P);
        if (!scale.on) continue;
        const i = (y * SIZE + x) * 4;
        // Which scale: the same two numbers over the whole of it.
        data[i] = Math.round(dragonCorner(scale) * 255);
        data[i + 1] = Math.round(dragonTeal(scale, cubeNoise) * 255);
        // Nothing on the rim round the sticker, nor under it, and
        // nothing on the ivory ridge: the paint puts those over the
        // scales, and so must the light.
        const u = P[0] * F.u[0] + P[1] * F.u[1] + P[2] * F.u[2];
        const v = P[0] * F.v[0] + P[1] * F.v[1] + P[2] * F.v[2];
        let clear = Math.max(0, Math.min(1, (Math.hypot(u, v) - rim) / 1.5));
        const light = dragonLight(scale);
        const hide = Math.max(0, Math.min(1, scale.edge / 1.4)) * (1 - scale.shade * 0.6);
        const ridge = dragonRidgeAt(P);
        if (ridge) clear *= Math.max(0, Math.min(1, -ridge.edge / 1.5));
        data[i + 2] = Math.round(light * clear * 255);
        data[i + 3] = Math.round(hide * clear * 255);
      }
    },
    done: () => {
      const texture = new THREE.DataTexture(data, SIZE, SIZE);
      // Data, not colour: read back exactly as written. No mipmaps, which
      // would average one scale's numbers with its neighbour's.
      texture.colorSpace = THREE.NoColorSpace;
      texture.wrapS = THREE.ClampToEdgeWrapping;
      texture.wrapT = THREE.ClampToEdgeWrapping;
      texture.magFilter = THREE.LinearFilter;
      texture.minFilter = THREE.LinearFilter;
      texture.generateMipmaps = false;
      texture.needsUpdate = true;
      return texture;
    },
  };
}

const f = (n: number) => n.toFixed(4);

/**
 * How squarely each corner of the mesh faces the eye, handed on to the
 * fragment shader: its outward direction and the line from it to the
 * camera, both in the camera's own space, which three.js gives every
 * vertex shader (`normal`, `normalMatrix`, `mvPosition`).
 */
const VERTEX_DECLARE = `varying float vDragonFacing;
void main() {`;
const VERTEX_FACING = `#include <project_vertex>
  vDragonFacing = abs(dot(normalize(normalMatrix * normal), normalize(-mvPosition.xyz)));`;

const DECLARE = `uniform float uDragonTurn;
uniform float uDragonRipple;
uniform sampler2D uDragonMap;
varying float vDragonFacing;
void main() {`;

/** The pale mint a scale is lifted to by the ripple, as the shader counts colour (the paint is stored as sRGB and worked on as light). */
const MINT = [0xc4, 0xf4, 0xdc]
  .map((v) => {
    const c = v / 255;
    return f(c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  })
  .join(', ');

/**
 * Turn the scales. `lean` is where the scale sits between emerald (-1)
 * and teal (1) at this angle (dragonHueAt). Both ends are made from
 * the colour the texel is painted: the emerald by taking most of its
 * blue out and a little of its light, so it is a deep forest green and
 * never the bright green of the Green face (the keel and tip, which
 * are the palest part of a scale, keep their blue and stay mint); the
 * teal by taking red out and putting blue in, in proportion to the
 * green that is there. Both are in proportion to the paint, so a dark
 * seam stays dark and the hide never goes brighter than its own
 * lights. A scale leaning hard to teal also catches a little light
 * of its own along its keel and tip (the map's blue), which is the
 * glint that runs over the hide as it turns.
 *
 * Then the ripple (dragonRippleAt): a band across the die, lifting
 * the hide toward pale mint, most on the keel and tip of each scale.
 *
 * No powers: a square is worked out by multiplying, because a power of
 * nought is the one thing a phone's shader compiler may answer as it
 * likes.
 */
const SHIMMER_GLSL = `#include <map_fragment>
#ifdef USE_MAP
{
  vec4 dm = texture2D(uDragonMap, vMapUv);
  float lean = sin(vDragonFacing * ${f(T.viewTurn)} + dm.g * ${f(T.ownTurn)} + uDragonTurn);
  vec3 hide = diffuseColor.rgb;
  vec3 emerald = vec3(hide.r * ${f(T.emeraldRed)}, hide.g * ${f(T.emeraldGreen)}, hide.b * mix(${f(T.emeraldBlue)}, 1.0, dm.b * 0.7));
  vec3 teal = vec3(hide.r * ${f(T.tealRed)}, hide.g * ${f(T.tealGreen)}, hide.b + hide.g * ${f(T.tealBlue)});
  diffuseColor.rgb = mix(hide, mix(emerald, teal, 0.5 + 0.5 * lean), dm.a * ${f(T.hueGain)});
  float glint = max(0.0, lean);
  diffuseColor.rgb += vec3(0.25, 0.9, 0.85) * glint * glint * dm.b * ${f(T.glintGain)};
  float off = (dm.r - ((1.0 - uDragonRipple) * ${f(1 + 3 * T.rippleWidth)} - ${f(1.5 * T.rippleWidth)})) * ${f(1 / T.rippleWidth)};
  float band = exp(-off * off) * step(0.0001, uDragonRipple);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(${MINT}), band * (dm.b * ${f(T.rippleGain)} + dm.a * ${f(T.rippleWash)}));
}
#endif`;

/**
 * Six materials for a Dragon die: the painted hide as the map, with
 * the scales turned by the angle they are seen from.
 */
export function glowingDragonMaterials(shade: THREE.MeshBasicMaterialParameters, body: string): THREE.MeshBasicMaterial[] {
  return createDieFaceTextures('dragon', body, body).map((map, face) => {
    const material = new THREE.MeshBasicMaterial({ map, ...shade });
    const glowMap = dragonGlowTexture(face);
    material.onBeforeCompile = (shader) => {
      shader.uniforms.uDragonTurn = DRAGON_TURN;
      shader.uniforms.uDragonRipple = DRAGON_RIPPLE;
      shader.uniforms.uDragonMap = { value: glowMap };
      shader.vertexShader = shader.vertexShader
        .replace('void main() {', VERTEX_DECLARE)
        .replace('#include <project_vertex>', VERTEX_FACING);
      shader.fragmentShader = shader.fragmentShader
        .replace('void main() {', DECLARE)
        .replace('#include <map_fragment>', SHIMMER_GLSL);
    };
    // Every side compiles to the one program; the map is a uniform.
    material.customProgramCacheKey = () => 'die-dragon-glow';
    return material;
  });
}
