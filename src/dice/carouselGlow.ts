import * as THREE from 'three';
import { cachedTexture, paintNow, RowPainting, rowJob } from '../arena/textureCache';
import type { SceneryTick } from '../arena/sceneryClock';
import { TUNING } from '../game/tuning';
import { createDieFaceTextures, dieFaceSampler, sheetToCube } from './patterns';
import { CAROUSEL_BULB_GAP, carouselBulbAt, carouselBulbGlass } from './paintCarousel';

/**
 * The Carousel dice, alight: the ring of light bulbs round every color
 * chasing round while a die rolls, and all of them lit at once,
 * twinkling, where it lands. Season "Big Top & Boardwalk"
 * (docs/seasons-3-to-8.md), built 13 Dec 2026.
 *
 * The shell is painted once (paintCarousel.ts): the canopy, the horses,
 * and ninety-six bulbs painted softly lit. Repainting it every frame
 * to light a bulb would cost more than the rest of the board together,
 * so this is the Circuit Board's trick (circuitPulse.ts), "but as
 * dots" in the plan's words: paint once, let the GPU do the lighting.
 *
 * What is painted once is a BULB MAP of each side: for every texel near
 * a bulb, which of the four turns of the chase that bulb takes (red),
 * a number of its own to twinkle by (green), how much of the texel its
 * glass covers (blue) and how much of its light reaches the texel
 * (alpha). It is worked out from the same function the paint puts its
 * bulbs by (carouselBulbAt), so the light sits on the bulb.
 *
 * THE CHASE is the oldest trick a fairground has: every fourth bulb
 * lit, then the next along, then the next, so the light seems to run
 * round the ring, the way the horses face. One clock for the whole die, kept here in
 * JavaScript and handed to the shader as a number; it runs fast while
 * a die rolls and idles, slow and soft, while the dice lie still. A
 * bulb comes up and dies away over a few frames, so the light RUNS;
 * it does not blink. Between its turns a bulb is dark glass, which is
 * what lets the lit ones be seen.
 *
 * NO STROBE. The landing is ONE lighting-up a throw: every bulb on at
 * once, each twinkling a little to its own time (never off, never in
 * step), dying away over `flareSeconds`. A second die coming down while
 * it fades holds it a little longer and does not start it again. The
 * bulbs are dots on a die; nothing here lights the board.
 * The game is for five-year-olds.
 *
 * The six color stickers are separate pieces floating above the shell
 * (DieMesh), so none of this can reach them, and no bulb is anywhere
 * near one.
 *
 * Looks only. Nothing here reaches the physics or the settle rule.
 */

const T = TUNING.carousel;
const SIZE = 64;
/** A ring is lit in four turns: sixteen bulbs, so four are lit at once, one in each quarter. */
export const CAROUSEL_TURNS = 4;
/** How far a bulb's light reaches over the paint round it, in texels: short of the next bulb's. */
export const CAROUSEL_HALO = CAROUSEL_BULB_GAP / 2 - 0.2;

/** What the shader reads each frame. Shared by both dice. */
export const CAROUSEL_CHASE = { value: 0 };
export const CAROUSEL_GAIN: { value: number } = { value: T.idleGain };
export const CAROUSEL_FLARE = { value: 0 };
export const CAROUSEL_TIME = { value: 0 };
/** How much darker than its paint the glass of an unlit bulb is: a little while the dice lie still, a lot while one rolls. */
export const CAROUSEL_DARK: { value: number } = { value: T.darkAtRest };
/** How hard the dice are rolling, 0 to 1. */
export const CAROUSEL_ROLL = { value: 0 };

/**
 * Which turn of the chase bulb `k` of a ring takes, as the map carries
 * it in red: 1/8, 3/8, 5/8 or 7/8. Bulbs are counted counter-clockwise
 * and the turns the other way, so the light runs clockwise, as the
 * horses do.
 */
export function carouselTurn(k: number): number {
  return (((CAROUSEL_TURNS - (k % CAROUSEL_TURNS)) % CAROUSEL_TURNS) + 0.5) / CAROUSEL_TURNS;
}

/**
 * A number of a bulb's own, 0..1, to twinkle by: a whole-number hash
 * of its side and its place in the ring, so every phone agrees.
 */
export function carouselSeed(side: number, k: number): number {
  let h = (Math.imul(side + 1, 0x9e3779b1) ^ Math.imul(k + 7, 0x85ebca6b)) >>> 0;
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d) >>> 0;
  return ((h ^ (h >>> 13)) >>> 0) / 4294967296;
}

const ramp = (from: number, to: number, v: number) => {
  const t = Math.max(0, Math.min(1, (v - from) / (to - from)));
  return t * t * (3 - 2 * t);
};

/**
 * How lit the chase makes a bulb whose turn is `turn`, with the chase
 * clock at `chase` (it counts whole cycles of the four turns): up
 * over the first of its turn, held, and dying away into the next
 * bulb's, so two turns overlap and the light runs. The shader does the
 * same sum.
 */
export function carouselChaseAt(chase: number, turn: number): number {
  const w = chase - turn - Math.floor(chase - turn);
  return ramp(0, T.chaseRise, w) * (1 - ramp(T.chaseHold, T.chaseHold + T.chaseFall, w));
}

/** How bright a bulb twinkles at `seconds`, between `1 - twinkleDepth` and 1: never off. The shader does the same. */
export function carouselTwinkleAt(seconds: number, seed: number): number {
  return 1 - T.twinkleDepth * (0.5 + 0.5 * Math.sin(seconds * T.twinkleRate + seed * Math.PI * 2));
}

/** How lit the landing holds every bulb while the flare is at `flare` (1 the moment a die lands, 0 when it is over): full for most of it, then away. */
export function carouselFlareAt(flare: number): number {
  return ramp(0, T.flareTail, flare);
}

let lastSeconds = NaN;
let rolling = false;

/**
 * Works out the frame's numbers. Registered by DieMesh while a
 * Carousel die is out. Allocates nothing: it only writes numbers.
 */
export const CAROUSEL_TICK: SceneryTick = (seconds) => {
  // A jump (the first frame, the board starting again after a menu)
  // counts as no time at all.
  const dt = Number.isNaN(lastSeconds) ? 0 : Math.min(0.1, Math.max(0, seconds - lastSeconds));
  lastSeconds = seconds;
  // The chase quickens while a die says it is rolling and idles again
  // when none has said so since the last frame: an effect thrown away
  // mid-roll cannot leave the lights racing for ever.
  CAROUSEL_ROLL.value = rolling
    ? Math.min(1, CAROUSEL_ROLL.value + dt / T.riseSeconds)
    : Math.max(0, CAROUSEL_ROLL.value - dt / T.calmSeconds);
  rolling = false;
  const roll = CAROUSEL_ROLL.value;
  // The clock is ADDED to, never worked out from the time, so the light does not jump when the speed changes.
  // Kept small: it is only ever read through its fraction.
  CAROUSEL_CHASE.value = (CAROUSEL_CHASE.value + dt * (T.idleCycles + (T.rollCycles - T.idleCycles) * roll)) % 64;
  CAROUSEL_GAIN.value = T.idleGain + (1 - T.idleGain) * roll;
  CAROUSEL_DARK.value = T.darkAtRest + (T.darkGlass - T.darkAtRest) * roll;
  CAROUSEL_TIME.value = seconds % 600;
  if (CAROUSEL_FLARE.value > 0) CAROUSEL_FLARE.value = Math.max(0, CAROUSEL_FLARE.value - dt / T.flareSeconds);
};

/** A die is tumbling this frame: the lights chase. Said every frame it is true. */
export function carouselRolling(): void {
  rolling = true;
}

/**
 * A die has just come down. The first of a throw lights every bulb at
 * once, fading over `flareSeconds`. Another die coming down in the
 * same throw only holds what is left of it up to `flareJoin`: one
 * lighting-up a throw, never a flicker.
 */
export function carouselLanded(first = true): void {
  CAROUSEL_FLARE.value = first ? 1 : Math.max(CAROUSEL_FLARE.value, T.flareJoin);
}

/**
 * The bulb map of one side, as a texture: the bulb's turn in red, its
 * own number in green, its glass in blue, its light in alpha. Cut from
 * the die exactly as the paint is (dieFaceSampler), so it lines up
 * with the paint texel for texel.
 */
export function carouselGlowTexture(face: number): THREE.Texture {
  return cachedTexture(`die:carousel-glow:${face}`, () => paintNow(carouselGlowPainting(face)));
}

/** The same map a row at a time, for the warm-up (warmPreviews.ts). */
export function carouselGlowJob(face: number): { step(): boolean } | null {
  return rowJob(`die:carousel-glow:${face}`, () => carouselGlowPainting(face));
}

/** One texel of the map, as four numbers 0..1: turn, seed, glass, light. For the painting and for the tests. */
export function carouselGlowAt(P: readonly number[]): [number, number, number, number] {
  const bulb = carouselBulbAt(P);
  const reach = Math.max(0, 1 - bulb.off / CAROUSEL_HALO);
  // "Which bulb" is written however far off it is, so that where the GPU blends a lit texel with the dark one
  // beside it, it blends the light and not the bulb.
  return [carouselTurn(bulb.k), carouselSeed(bulb.side, bulb.k), carouselBulbGlass(bulb.off), reach * reach * (3 - 2 * reach)];
}

function carouselGlowPainting(face: number): RowPainting {
  const data = new Uint8Array(SIZE * SIZE * 4);
  const at = dieFaceSampler((sx, sy) => sheetToCube(sx, sy), face);
  return {
    rows: SIZE,
    row(y) {
      for (let x = 0; x < SIZE; x++) {
        const [turn, seed, glass, light] = carouselGlowAt(at(x, y));
        const i = (y * SIZE + x) * 4;
        data[i] = Math.round(turn * 255);
        data[i + 1] = Math.round(seed * 255);
        data[i + 2] = Math.round(glass * 255);
        data[i + 3] = Math.round(light * 255);
      }
    },
    done: () => {
      const texture = new THREE.DataTexture(data, SIZE, SIZE);
      // Data, not color: read back exactly as written. No mipmaps, which
      // would average one bulb's turn with the next one's.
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

const DECLARE = `uniform float uCarouselChase;
uniform float uCarouselGain;
uniform float uCarouselFlare;
uniform float uCarouselTime;
uniform float uCarouselDark;
uniform sampler2D uCarouselMap;
void main() {`;

const f = (n: number) => n.toFixed(4);
const linear = (hex: number[]) =>
  hex
    .map((v) => {
      const c = v / 255;
      return f(c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
    })
    .join(', ');

/**
 * A bulb alight: a warm white, as the shader counts color (the paint
 * is stored as sRGB and worked on as light). Not the Yellow of a face:
 * it is far paler. And the light it throws on the paint round it.
 */
export const CAROUSEL_LIT_HEX = '#fff4d2';
const LIT = linear([0xff, 0xf4, 0xd2]);
const THROWN = linear([0xff, 0xd9, 0x9a]);

/**
 * Light the bulbs. For the bulb a texel belongs to: how lit the chase
 * has it (carouselChaseAt, times how hard the dice are rolling) and
 * how lit the landing has it (carouselFlareAt, twinkling to the bulb's
 * own time), whichever is the more.
 *
 * A bulb that is not lit is DARK GLASS: the paint under it is dimmed,
 * a little while the dice lie still and a lot while one rolls, so the
 * lit ones stand out and the light is seen to run. A lit bulb's glass turns the warm white,
 * and it throws a little warm light on the paint round it (the map's
 * alpha, squared by multiplying: a power is the one thing a phone's
 * shader compiler may answer as it likes).
 */
const CHASE_GLSL = `#include <map_fragment>
#ifdef USE_MAP
{
  vec4 cm = texture2D(uCarouselMap, vMapUv);
  float w = fract(uCarouselChase - cm.r);
  float chase = smoothstep(0.0, ${f(T.chaseRise)}, w) * (1.0 - smoothstep(${f(T.chaseHold)}, ${f(T.chaseHold + T.chaseFall)}, w));
  float twinkle = 1.0 - ${f(T.twinkleDepth)} * (0.5 + 0.5 * sin(uCarouselTime * ${f(T.twinkleRate)} + cm.g * 6.2832));
  float flare = smoothstep(0.0, ${f(T.flareTail)}, uCarouselFlare) * twinkle;
  float lit = max(chase * uCarouselGain, flare);
  diffuseColor.rgb *= 1.0 - cm.b * uCarouselDark * (1.0 - lit);
  diffuseColor.rgb += vec3(${THROWN}) * cm.a * cm.a * (1.0 - cm.b) * lit * ${f(T.thrownGain)};
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(${LIT}), cm.b * lit);
}
#endif`;

/**
 * Six materials for a Carousel die: the painted carousel as the map,
 * with its bulbs lit on the shared clock.
 */
export function glowingCarouselMaterials(shade: THREE.MeshBasicMaterialParameters, body: string): THREE.MeshBasicMaterial[] {
  return createDieFaceTextures('carousel', body, body).map((map, face) => {
    const material = new THREE.MeshBasicMaterial({ map, ...shade });
    const glowMap = carouselGlowTexture(face);
    material.onBeforeCompile = (shader) => {
      shader.uniforms.uCarouselChase = CAROUSEL_CHASE;
      shader.uniforms.uCarouselGain = CAROUSEL_GAIN;
      shader.uniforms.uCarouselFlare = CAROUSEL_FLARE;
      shader.uniforms.uCarouselTime = CAROUSEL_TIME;
      shader.uniforms.uCarouselDark = CAROUSEL_DARK;
      shader.uniforms.uCarouselMap = { value: glowMap };
      shader.fragmentShader = shader.fragmentShader
        .replace('void main() {', DECLARE)
        .replace('#include <map_fragment>', CHASE_GLSL);
    };
    // Every side compiles to the one program; the map is a uniform.
    material.customProgramCacheKey = () => 'die-carousel-glow';
    return material;
  });
}
