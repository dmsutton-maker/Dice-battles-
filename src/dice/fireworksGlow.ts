import * as THREE from 'three';
import { cachedTexture, paintNow, RowPainting, rowJob } from '../arena/textureCache';
import type { SceneryTick } from '../arena/sceneryClock';
import { TUNING } from '../game/tuning';
import { createDieFaceTextures, cubeFace, dieFaceSampler, FACE_FRAMES, sheetToCube, STICKER_FRACTION } from './patterns';
import { fireworksLight } from './paintFireworks';

/**
 * The Fireworks dice, LIT FROM WITHIN (15 Dec 2026). David chose the
 * sketch whose words were: "The bursts would slowly brighten and fade,
 * one after another, so the dice seems lit from within."
 *
 * The shell is painted once (paintFireworks.ts), a 64-texel picture of
 * every burst, soft. Repainting it every frame to brighten one burst
 * would cost more than the rest of the board together, so this is the
 * Carousel's trick (carouselGlow.ts): paint once, let the GPU do the
 * lighting.
 *
 * What is painted once is a GLOW MAP of each side, at twice the
 * shell's resolution so that the fine trails the shell is too coarse
 * for are drawn here: the light of every burst at that texel (red,
 * green, blue, its square root, so the faint end of a glow keeps its
 * steps) and the TURN it brightens on (alpha). It is worked out from
 * the same function the paint is (fireworksLight), so the light sits
 * on the painted burst, and it is nothing at all under and round the
 * color sticker.
 *
 * THE ROUND. One clock for the whole dice, handed to the shader as a
 * number. Every burst has one turn a round: it comes up fast and dies
 * away slowly, as a shell does in the sky, and between its turns it
 * still glows a little. The round is slow while the dice lie still
 * (six seconds) and quickens while one rolls.
 *
 * NO STROBE. Where a dice lands every burst is at its brightest at
 * once, the finale, and dies away over `flareSeconds`: one a throw. A
 * second dice coming down while it fades holds it a little longer and
 * does not start it again. Light is only ever ADDED to the paint,
 * smoothly; nothing blinks. The game is for five-year-olds.
 *
 * It follows the board's own clock (sceneryClock.ts), so it runs while
 * the board draws and holds still when the board stops: it keeps no
 * phone drawing that was not drawing already. Nothing is allocated in
 * a frame.
 *
 * The six color stickers are separate pieces floating above the shell
 * (DieMesh), so none of this can reach them.
 *
 * Looks only. Nothing here reaches the physics or the settle rule.
 */

const T = TUNING.fireworks;
const SIZE = 64;
/** The glow map is this many texels across: twice the shell's, so a trail half a shell texel wide is drawn. */
export const FIREWORKS_GLOW_SIZE = 128;
/** How wide a trail is in the glow map, in shell texels, and how much of the haze and bloom it carries. */
export const FIREWORKS_GLOW_SOFT = 0.3;
export const FIREWORKS_GLOW_HAZE = 0.5;

/** What the shader reads each frame. Shared by both dice. */
export const FIREWORKS_ROUND = { value: 0 };
export const FIREWORKS_GAIN: { value: number } = { value: T.glowIdle };
export const FIREWORKS_FLARE = { value: 0 };
/** How hard the dice are rolling, 0 to 1. */
export const FIREWORKS_ROLL = { value: 0 };

const ramp = (from: number, to: number, v: number) => {
  const t = Math.max(0, Math.min(1, (v - from) / (to - from)));
  return t * t * (3 - 2 * t);
};

/**
 * How bright the round has a burst whose turn is `turn`, with the
 * clock at `round` (it counts whole rounds): 0 between turns, 1 at its
 * brightest. The shader does the same sum.
 */
export function fireworksPulseAt(round: number, turn: number): number {
  const w = round - turn - Math.floor(round - turn);
  return ramp(0, T.glowRise, w) * (1 - ramp(T.glowHold, T.glowHold + T.glowFall, w));
}

/** How bright the finale holds every burst while the flare is at `flare` (1 the moment a dice lands, 0 when it is over). */
export function fireworksFlareAt(flare: number): number {
  return ramp(0, T.flareTail, flare);
}

/** How much of its added light a burst shows: what it glows with between turns, up to all of it on its turn or in the finale. The shader does the same. */
export function fireworksGlowAt(round: number, turn: number, gain: number, flare: number): number {
  return Math.max(gain + (1 - gain) * fireworksPulseAt(round, turn), fireworksFlareAt(flare));
}

let lastSeconds = NaN;
let rolling = false;

/**
 * Works out the frame's numbers. Registered by DieMesh while a
 * Fireworks dice is out. Allocates nothing: it only writes numbers.
 */
export const FIREWORKS_TICK: SceneryTick = (seconds) => {
  // A jump (the first frame, the board starting again after a menu) counts as no time at all.
  const dt = Number.isNaN(lastSeconds) ? 0 : Math.min(0.1, Math.max(0, seconds - lastSeconds));
  lastSeconds = seconds;
  // The round quickens while a dice says it is rolling and idles again when none has said so since the last
  // frame: an effect thrown away mid-roll cannot leave it racing for ever.
  FIREWORKS_ROLL.value = rolling
    ? Math.min(1, FIREWORKS_ROLL.value + dt / T.glowRiseSeconds)
    : Math.max(0, FIREWORKS_ROLL.value - dt / T.glowCalmSeconds);
  rolling = false;
  const roll = FIREWORKS_ROLL.value;
  // ADDED to, never worked out from the time, so the light does not jump when the speed changes. Kept small: it
  // is only ever read through its fraction.
  FIREWORKS_ROUND.value = (FIREWORKS_ROUND.value + dt * (T.glowIdleCycles + (T.glowRollCycles - T.glowIdleCycles) * roll)) % 64;
  FIREWORKS_GAIN.value = T.glowIdle + (T.glowRoll - T.glowIdle) * roll;
  if (FIREWORKS_FLARE.value > 0) FIREWORKS_FLARE.value = Math.max(0, FIREWORKS_FLARE.value - dt / T.flareSeconds);
};

/** A dice is tumbling this frame: the round quickens. Said every frame it is true. */
export function fireworksRolling(): void {
  rolling = true;
}

/**
 * A dice has just come down. The first of a throw is the finale, every
 * burst at once, fading over `flareSeconds`. Another dice coming down
 * in the same throw only holds what is left of it up to `flareJoin`:
 * one a throw, never a flicker.
 */
export function fireworksLanded(first = true): void {
  FIREWORKS_FLARE.value = first ? 1 : Math.max(FIREWORKS_FLARE.value, T.flareJoin);
}

let light: ReturnType<typeof fireworksLight> | null = null;
const SUM = [0, 0, 0];

/**
 * One point of the map, as four numbers 0..1 into `out`: the light the
 * glow adds there at its brightest (red, green, blue, as light) and
 * the turn it brightens on. For the painting and for the tests.
 */
export function fireworksGlowLight(P: readonly number[], out: number[]): number[] {
  light ??= fireworksLight(FACE_FRAMES, cubeFace, STICKER_FRACTION * SIZE);
  const turn = light.at(P, FIREWORKS_GLOW_SOFT, FIREWORKS_GLOW_HAZE, SUM);
  // As film takes it: a lot of light burns out toward white, and never more than all of it.
  out[0] = 1 - Math.exp(-SUM[0]);
  out[1] = 1 - Math.exp(-SUM[1]);
  out[2] = 1 - Math.exp(-SUM[2]);
  out[3] = turn;
  return out;
}

/**
 * The glow map of one side, as a texture. Cut from the dice exactly as
 * the paint is (dieFaceSampler), at twice its resolution, so it lines
 * up with the paint.
 */
export function fireworksGlowTexture(face: number): THREE.Texture {
  return cachedTexture(`die:fireworks-glow:${face}`, () => paintNow(fireworksGlowPainting(face)));
}

/** The same map a row at a time, for the warm-up (warmPreviews.ts). */
export function fireworksGlowJob(face: number): { step(): boolean } | null {
  return rowJob(`die:fireworks-glow:${face}`, () => fireworksGlowPainting(face));
}

function fireworksGlowPainting(face: number): RowPainting {
  const N = FIREWORKS_GLOW_SIZE;
  const scale = N / SIZE;
  const data = new Uint8Array(N * N * 4);
  const at = dieFaceSampler((sx, sy) => sheetToCube(sx, sy), face);
  const px = [0, 0, 0, 0];
  return {
    rows: N,
    row(y) {
      for (let x = 0; x < N; x++) {
        // Texel (x, y) of the map is the point ((x + 0.5) / scale - 0.5) of the shell's own texels.
        fireworksGlowLight(at((x + 0.5) / scale - 0.5, (y + 0.5) / scale - 0.5), px);
        const i = (y * N + x) * 4;
        data[i] = Math.round(Math.sqrt(px[0]) * 255);
        data[i + 1] = Math.round(Math.sqrt(px[1]) * 255);
        data[i + 2] = Math.round(Math.sqrt(px[2]) * 255);
        data[i + 3] = Math.round(px[3] * 255);
      }
    },
    done: () => {
      const texture = new THREE.DataTexture(data, N, N);
      // Data, not color: read back exactly as written, and squared in the shader.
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

const DECLARE = `uniform float uFireworksRound;
uniform float uFireworksGain;
uniform float uFireworksFlare;
uniform sampler2D uFireworksMap;
void main() {`;

const f = (n: number) => n.toFixed(4);

/**
 * Add the glow. For the burst a texel belongs to: how far through its
 * turn the round has it (fireworksPulseAt), over what it glows with
 * between turns, or the finale, whichever is the more
 * (fireworksGlowAt). The map's light is its square root, squared here
 * by multiplying: a power is the one thing a phone's shader compiler
 * may answer as it likes.
 */
const GLOW_GLSL = `#include <map_fragment>
#ifdef USE_MAP
{
  vec4 fw = texture2D(uFireworksMap, vMapUv);
  float w = fract(uFireworksRound - fw.a);
  float pulse = smoothstep(0.0, ${f(T.glowRise)}, w) * (1.0 - smoothstep(${f(T.glowHold)}, ${f(T.glowHold + T.glowFall)}, w));
  float lit = max(uFireworksGain + (1.0 - uFireworksGain) * pulse, smoothstep(0.0, ${f(T.flareTail)}, uFireworksFlare));
  diffuseColor.rgb += fw.rgb * fw.rgb * lit * ${f(T.glowGain)};
}
#endif`;

/**
 * Six materials for a Fireworks dice: the painted sky as the map, with
 * its bursts brightened on the shared clock.
 */
export function glowingFireworksMaterials(shade: THREE.MeshBasicMaterialParameters, body: string): THREE.MeshBasicMaterial[] {
  return createDieFaceTextures('fireworks', body, body).map((map, face) => {
    const material = new THREE.MeshBasicMaterial({ map, ...shade });
    const glowMap = fireworksGlowTexture(face);
    material.onBeforeCompile = (shader) => {
      shader.uniforms.uFireworksRound = FIREWORKS_ROUND;
      shader.uniforms.uFireworksGain = FIREWORKS_GAIN;
      shader.uniforms.uFireworksFlare = FIREWORKS_FLARE;
      shader.uniforms.uFireworksMap = { value: glowMap };
      shader.fragmentShader = shader.fragmentShader
        .replace('void main() {', DECLARE)
        .replace('#include <map_fragment>', GLOW_GLSL);
    };
    // Every side compiles to the one program; the map is a uniform.
    material.customProgramCacheKey = () => 'die-fireworks-glow';
    return material;
  });
}
