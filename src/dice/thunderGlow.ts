import * as THREE from 'three';
import { cachedTexture, paintNow, RowPainting, rowJob } from '../arena/textureCache';
import type { SceneryTick } from '../arena/sceneryClock';
import { TUNING } from '../game/tuning';
import { createDieFaceTextures, dieFaceSampler, FACE_FRAMES, sheetToCube, STICKER_FRACTION } from './patterns';
import { FORK_REACH, forkBloom, forkLine, THUNDER_FORKS, thunderForkAt } from './paintThunder';

/**
 * The Thunder dice, alight: lightning crackling along the forks painted
 * on the shell while a die rolls, and one flash on every fork at once
 * where it lands. Season "Rumble & Rain" (docs/seasons-3-to-8.md),
 * built 11 Dec 2026.
 *
 * The shell is painted once (paintThunder.ts): storm cloud, with three
 * forks of lightning painted pale and quiet. Repainting it every frame
 * to light a fork would cost more than the rest of the board together,
 * so this is the Circuit Board's trick (circuitPulse.ts): paint once,
 * let the GPU do the lighting.
 *
 * What is painted once is a FORK MAP of each side: for every texel near
 * a fork, how far along that fork it is (0 at its root, 1 at its
 * furthest tip), which fork, how much of the texel the line itself
 * covers, and how much of the fork's light reaches the texel when it is
 * struck. The map agrees on both sides of every edge of the die for
 * the same reason the paint does: both are measured from the same line
 * through space.
 *
 * WHEN a fork is struck is worked out here, in JavaScript, once a
 * frame, and handed to the shader as two numbers a fork: how long ago
 * its strike began and how strong it is. Time is cut into beats; a
 * whole-number hash of the beat says whether this fork is struck on it
 * and how late into it, so the gaps are uneven (a crackle, not a tick),
 * every phone agrees, tests/diceThunder.test.ts can count the strikes,
 * and diceThunder.ts can throw its bolts on the same beat. The shader
 * only draws it: the light runs out from the root to the tips, and
 * fades behind.
 *
 * A STRIKE LIGHTS AN AREA. The fork goes white-blue and fat, the dark
 * sky for a third of a side round it blooms blue, and the cloud inside
 * that light turns pale, as a thundercloud does. The first build only
 * turned a pale line a little paler, and at the size of a die on a
 * phone six pictures of it rolling looked the same. Between strikes a
 * fork is dark again, which is what lets the next one be seen.
 *
 * NO STROBE. A strike lights one fork and what is round it, and fades
 * in a quarter of a second. The landing flash is ONE flash a throw:
 * every fork alight at once, the cloud painted on the shell lifted
 * pale from inside, and the SKY LEFT DARK, so it is a storm with
 * lightning in it and never a white cube. It dies away over
 * `flareSeconds`; a second die coming down while it fades holds it a
 * little longer and does not start it again. The game is for
 * five-year-olds.
 *
 * The six colour stickers are separate pieces floating above the shell
 * (DieMesh), so none of this can reach them, and the map is empty
 * under them and on the rim round them besides.
 *
 * Looks only. Nothing here reaches the physics or the settle rule.
 */

const T = TUNING.thunder;
const SIZE = 64;
/** The forks, counted once: the shader is handed one number a fork in a vec3, so there are three. */
const FORKS = THUNDER_FORKS.length;

/** What the shader reads each frame. Shared by both dice. */
export const THUNDER_SINCE = { value: new THREE.Vector3(99, 99, 99) };
export const THUNDER_GAIN = { value: new THREE.Vector3(0, 0, 0) };
export const THUNDER_FLARE = { value: 0 };
/** How hard the dice are rolling, 0 to 1: what turns the rare flicker of a die at rest into a crackle. */
export const THUNDER_ROLL = { value: 0 };

/** "No strike": so long ago that nothing of one is left. */
const LONG_AGO = 99;

/**
 * A hash of two whole numbers, 0..1, in whole-number arithmetic only:
 * the same answer on every phone, which a hash through sin() in a
 * shader is not.
 */
function hash(a: number, b: number): number {
  let h = (Math.imul(a | 0, 0x9e3779b1) ^ Math.imul(b | 0, 0x85ebca6b)) >>> 0;
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d) >>> 0;
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39) >>> 0;
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
}

/** Where fork `i`'s beats sit against the clock, 0..1: what the map carries in green. */
export function thunderPhase(i: number): number {
  return (i + 1) / (FORKS + 1);
}

/** One fork's strike at one moment. */
export interface ThunderStrike {
  /** Which beat of the clock this is, for this fork. */
  beat: number;
  /** Seconds since the strike of this beat began; negative while it has yet to. */
  since: number;
  /** How strong it is: 0 when the fork is not struck on this beat at all. */
  gain: number;
}
const STRIKE: ThunderStrike = { beat: 0, since: 0, gain: 0 };

/**
 * Fork `i`'s strike at `seconds` on the board's clock, while the dice
 * are rolling `roll` hard (0 at rest, 1 tumbling). Always the same
 * answer for the same moment. Writes into one object, reused: this
 * runs every frame.
 */
export function thunderStrike(seconds: number, i: number, roll: number): ThunderStrike {
  const at = seconds * T.strikesPerSecond + thunderPhase(i) * T.phaseSpread;
  const beat = Math.floor(at);
  const dice = hash(beat, i);
  const idle = dice < T.idleChance ? T.idleGain : 0;
  const rolling = dice < T.rollChance ? 1 : 0;
  STRIKE.beat = beat;
  STRIKE.since = (at - beat - hash(beat, i + 31) * T.strikeJitter) / T.strikesPerSecond;
  STRIKE.gain = idle + (rolling - idle) * roll;
  return STRIKE;
}

/**
 * How bright a struck fork is `since` seconds after its strike began,
 * at a texel `along` it (0 at the root, 1 at the tips). Dark until the
 * light has run that far; then a bright bead as it arrives, the fork
 * held alight for a moment, and a shimmering fade. The shader does the
 * same sum (STRIKE_GLSL below).
 */
export function thunderStrikeAt(since: number, along: number): number {
  const s = since - along * T.runSeconds;
  if (s < 0) return 0;
  const held = Math.min(1, Math.exp(-(s - T.strikeHold) * T.fade));
  return held * (0.8 + 0.2 * Math.cos(s * T.shimmer)) + T.headGain * Math.exp(-s * T.headFade);
}

/**
 * How bright the landing flash makes a fork at a texel `along` it,
 * while the flash is at `flare` (1 the moment a die lands, fading to
 * 0): every fork alight at once, and a brighter bead that runs from
 * the root to the tips as the flash fades. The shader does the same.
 */
export function thunderFlashAt(flare: number, along: number): number {
  return flare * (0.75 + 0.7 * Math.exp(-Math.abs(along - (1 - flare) * 1.3) * 7));
}

let lastSeconds = NaN;
let rolling = false;
/** The beat each fork last began a strike on, and how many strikes of a rolling die have begun in all. */
const begun: number[] = THUNDER_FORKS.map(() => -1);
let struck = 0;

/**
 * Works out the frame's numbers. Registered by DieMesh while a Thunder
 * die is out. Allocates nothing: it only writes numbers.
 */
export const THUNDER_TICK: SceneryTick = (seconds) => {
  // A jump (the first frame, the board starting again after a menu)
  // counts as no time at all.
  const dt = Number.isNaN(lastSeconds) ? 0 : Math.min(0.1, Math.max(0, seconds - lastSeconds));
  lastSeconds = seconds;
  // The crackle comes up fast while a die says it is rolling and dies
  // away when none has said so since the last frame: an effect that is
  // thrown away mid-roll cannot leave the forks crackling for ever.
  THUNDER_ROLL.value = rolling
    ? Math.min(1, THUNDER_ROLL.value + dt / T.riseSeconds)
    : Math.max(0, THUNDER_ROLL.value - dt / T.calmSeconds);
  rolling = false;
  if (THUNDER_FLARE.value > 0) THUNDER_FLARE.value = Math.max(0, THUNDER_FLARE.value - dt / T.flareSeconds);
  for (let i = 0; i < FORKS; i++) {
    const s = thunderStrike(seconds, i, THUNDER_ROLL.value);
    const on = s.since >= 0 && s.gain > 0;
    THUNDER_SINCE.value.setComponent(i, on ? s.since : LONG_AGO);
    THUNDER_GAIN.value.setComponent(i, on ? s.gain : 0);
    // A strike of a ROLLING die that has just begun is counted, once,
    // for the bolts (diceThunder.ts). The faint flicker of a die at
    // rest throws none.
    if (on && s.beat !== begun[i]) {
      begun[i] = s.beat;
      if (s.gain > T.idleGain && s.since < 0.1) struck++;
    }
  }
};

/** A die is tumbling this frame: the forks crackle. Said every frame it is true. */
export function thunderRolling(): void {
  rolling = true;
}

/** How many strikes of a rolling die have begun since the game started: when it goes up, a fork has just been struck. */
export function thunderStruck(): number {
  return struck;
}

/**
 * A die has just come down. The first of a throw sets the flash off:
 * every fork at once, fading over `flareSeconds`. Another die coming
 * down in the same throw only holds what is left of it up to
 * `flareJoin`: one flash a throw, never a flicker.
 */
export function thunderLanded(first = true): void {
  THUNDER_FLARE.value = first ? 1 : Math.max(THUNDER_FLARE.value, T.flareJoin);
}

/**
 * The fork map of one side, as a texture: how far along its fork in
 * red, which fork in green, on the line in blue, in its light in alpha.
 * Cut from the die exactly as the paint is (dieFaceSampler), so it
 * lines up with the paint texel for texel.
 */
export function thunderGlowTexture(face: number): THREE.Texture {
  return cachedTexture(`die:thunder-glow:${face}`, () => paintNow(thunderGlowPainting(face)));
}

/** The same map a row at a time, for the warm-up (warmPreviews.ts). */
export function thunderGlowJob(face: number): { step(): boolean } | null {
  return rowJob(`die:thunder-glow:${face}`, () => thunderGlowPainting(face));
}

/**
 * How far round a texel a fork is looked for. Further than its light
 * reaches: "which fork" and "how far along" are written a few texels
 * past the last of the light, so that where the GPU blends a lit texel
 * with the dark one beside it, it blends the light and not the fork.
 */
const NAMED = FORK_REACH + 3;
/** How near the line a texel has to be for its edge to be worth smoothing, in texels past the line's own edge. */
const SMOOTHED = 2;

function thunderGlowPainting(face: number): RowPainting {
  const data = new Uint8Array(SIZE * SIZE * 4);
  const at = dieFaceSampler((sx, sy) => sheetToCube(sx, sy), face);
  const F = FACE_FRAMES[face];
  const rim = STICKER_FRACTION * SIZE * 1.1;
  const SS = 3;
  return {
    rows: SIZE,
    row(y) {
      for (let x = 0; x < SIZE; x++) {
        const P = at(x, y);
        const centre = thunderForkAt(P, NAMED);
        if (!centre) continue;
        const i = (y * SIZE + x) * 4;
        // "How far along" and "which fork" are read at the texel's
        // centre, where they are exact.
        data[i] = Math.round(centre.along * 255);
        data[i + 1] = Math.round(thunderPhase(centre.fork) * 255);
        // Nothing on the rim round the sticker, nor under it: the paint
        // puts the rim over the fork there, and so must the light.
        const u = P[0] * F.u[0] + P[1] * F.u[1] + P[2] * F.u[2];
        const v = P[0] * F.v[0] + P[1] * F.v[1] + P[2] * F.v[2];
        const clear = Math.max(0, Math.min(1, (Math.hypot(u, v) - rim) / 1.5));
        if (clear <= 0) continue;
        const bloom = forkBloom(centre);
        const off = centre.off;
        const half = centre.half;
        // The edge of the line is supersampled so it is soft. Its light
        // is gentle already and is read once.
        let line = 0;
        if (off < half + SMOOTHED) {
          for (let sy = 0; sy < SS; sy++) {
            for (let sx = 0; sx < SS; sx++) {
              const f = thunderForkAt(at(x + (sx + 0.5) / SS - 0.5, y + (sy + 0.5) / SS - 0.5), NAMED);
              if (f) line += forkLine(f);
            }
          }
        }
        data[i + 2] = Math.round((line / (SS * SS)) * clear * 255);
        data[i + 3] = Math.round(bloom * clear * 255);
      }
    },
    done: () => {
      const texture = new THREE.DataTexture(data, SIZE, SIZE);
      // Data, not colour: read back exactly as written. No mipmaps, which
      // would average "how far along" across texels that are on no fork.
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

const DECLARE = `uniform vec3 uThunderSince;
uniform vec3 uThunderGain;
uniform float uThunderFlare;
uniform sampler2D uThunderMap;
void main() {`;

const f = (n: number) => n.toFixed(4);

/**
 * A fork alight: the plan's white-blue, #d8e8ff, as the shader counts
 * colour (the paint is stored as sRGB and worked on as light). Not
 * white, and nowhere near yellow: it must never be read as the Yellow
 * face.
 */
const LIT = [0xd8, 0xe8, 0xff]
  .map((v) => {
    const c = v / 255;
    return f(c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  })
  .join(', ');

/** Where green falls between one fork's mark and the next: fork 0 is under the first, fork 2 over the second. */
const SPLIT_LOW = f((thunderPhase(0) + thunderPhase(1)) / 2);
const SPLIT_HIGH = f((thunderPhase(1) + thunderPhase(2)) / 2);

/**
 * Light the forks. For the fork a texel is on (green picks one of the
 * three): how long ago its strike began and how strong it is, the
 * light run out from the root and fading behind (thunderStrikeAt), and
 * the landing flash beside it (thunderFlashAt).
 *
 * The CLOUD is brightened, not painted over: cloud is the pale part of
 * the paint, so how pale a texel is says how much cloud it is. A strike
 * brightens the cloud its light reaches; the landing flash brightens
 * all of it, by less, so its pale tops go white and the grey under
 * them keeps its shape. The dark sky is only lifted a breath.
 *
 * The LIGHT ON THE SKY is added: electric blue, wide round a struck
 * fork (the map's alpha as it is), and white-blue close beside the
 * line (the fourth power of it, worked out by multiplying: a power of
 * nought is the one thing a phone's shader compiler may answer as it
 * likes). The landing flash has only the close light, round every
 * fork: wide round all three forks at once is what made a landing die
 * a white cube.
 *
 * Last the line itself is turned the white-blue of the plan, fattened
 * by the nearest of its own light: to twice its width and more by a
 * strike, and only a little by the landing flash, where every fork is
 * alight at once and each has to stay a line.
 */
const STRIKE_GLSL = `#include <map_fragment>
#ifdef USE_MAP
{
  vec4 tm = texture2D(uThunderMap, vMapUv);
  vec3 which = vec3(step(tm.g, ${SPLIT_LOW}), step(${SPLIT_LOW}, tm.g) * step(tm.g, ${SPLIT_HIGH}), step(${SPLIT_HIGH}, tm.g));
  float since = dot(which, uThunderSince) - tm.r * ${f(T.runSeconds)};
  float held = min(1.0, exp(-(since - ${f(T.strikeHold)}) * ${f(T.fade)}));
  float strike = dot(which, uThunderGain) * step(0.0, since) * (held * (0.8 + 0.2 * cos(since * ${f(T.shimmer)})) + ${f(T.headGain)} * exp(-since * ${f(T.headFade)}));
  float flash = uThunderFlare * (0.75 + 0.7 * exp(-abs(tm.r - (1.0 - uThunderFlare) * 1.3) * 7.0));
  float burst = uThunderFlare * uThunderFlare;
  float pale = dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722));
  float cloud = smoothstep(${f(T.cloudFrom)}, ${f(T.cloudTo)}, pale);
  float struck = min(1.5, strike);
  float bloom = tm.a * struck;
  float tight = tm.a * tm.a;
  tight *= tight;
  diffuseColor.rgb *= 1.0 + cloud * (burst * ${f(T.cloudFlash)} + bloom * ${f(T.cloudStrike)});
  diffuseColor.rgb += vec3(0.55, 0.68, 1.0) * burst * (${f(T.cloudLift)} + cloud * ${f(T.cloudWash)});
  diffuseColor.rgb += vec3(0.28, 0.52, 1.0) * bloom * ${f(T.bloomGain)};
  diffuseColor.rgb += vec3(0.6, 0.78, 1.0) * tight * (struck * ${f(T.nearGain)} + flash * ${f(T.flashGlow)});
  float fat = max(tm.b, smoothstep(${f(T.coreFrom)}, ${f(T.coreTo)}, tm.a));
  float slim = max(tm.b, smoothstep(${f(T.flashFrom)}, ${f(T.flashTo)}, tm.a));
  float core = max(fat * min(1.0, strike), slim * min(1.0, flash));
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(${LIT}), core * ${f(T.coreGain)});
}
#endif`;

/**
 * Six materials for a Thunder die: the painted storm as the map, with
 * the lightning lit along its forks on the shared clock.
 */
export function glowingThunderMaterials(shade: THREE.MeshBasicMaterialParameters, body: string): THREE.MeshBasicMaterial[] {
  return createDieFaceTextures('thunder', body, body).map((map, face) => {
    const material = new THREE.MeshBasicMaterial({ map, ...shade });
    const glowMap = thunderGlowTexture(face);
    material.onBeforeCompile = (shader) => {
      shader.uniforms.uThunderSince = THUNDER_SINCE;
      shader.uniforms.uThunderGain = THUNDER_GAIN;
      shader.uniforms.uThunderFlare = THUNDER_FLARE;
      shader.uniforms.uThunderMap = { value: glowMap };
      shader.fragmentShader = shader.fragmentShader
        .replace('void main() {', DECLARE)
        .replace('#include <map_fragment>', STRIKE_GLSL);
    };
    // Every side compiles to the one program; the map is a uniform.
    material.customProgramCacheKey = () => 'die-thunder-glow';
    return material;
  });
}
