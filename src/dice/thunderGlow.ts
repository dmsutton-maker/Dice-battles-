import * as THREE from 'three';
import { cachedTexture, paintNow, RowPainting, rowJob } from '../arena/textureCache';
import type { SceneryTick } from '../arena/sceneryClock';
import { TUNING } from '../game/tuning';
import { createDieFaceTextures, dieFaceSampler, FACE_FRAMES, sheetToCube, STICKER_FRACTION } from './patterns';
import { forkGlow, forkLine, THUNDER_FORKS, thunderForkAt } from './paintThunder';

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
 * covers, and how much of the light round it reaches the texel. Each
 * frame the shader works out, for each fork, whether it is struck:
 * time is cut into strikes, a hash of the strike's number says whether
 * this fork fires in it, and if it does the light runs from the root
 * to the tips in a fraction of the strike and fades behind. The map
 * agrees on both sides of every edge of the die for the same reason
 * the paint does: both are measured from the same line through space.
 *
 * Three numbers a frame say how much of that to show: the clock, how
 * hard the dice are rolling (the forks all but sleep on a die at rest:
 * a rare faint flicker and nothing more), and the flash of a landing.
 * diceThunder.ts sets the last two; they are worked out here in
 * JavaScript, where tests/diceThunder.test.ts can check them.
 *
 * NO STROBE. A strike lights one fork and the sky a few texels either
 * side of it, and fades. The one thing that lights the whole shell is
 * the landing flash: ONCE where a die comes down, the cloud painted on
 * it turns pale from inside, as a thundercloud does, and fades over
 * `flareSeconds`. It was first a lift of three parts in a hundred,
 * which nobody could see on a die the size of a fingertip. It is still
 * one flash that dies away, never a flicker. The game is for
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

/** What the shader reads each frame. Shared by both dice. */
export const THUNDER_TIME = { value: 0 };
export const THUNDER_ROLL = { value: 0 };
export const THUNDER_FLARE = { value: 0 };

/** How long the clock runs before it starts again: keeps the strike number small enough to hash exactly. */
const CLOCK_WRAP = 512;
/** How quickly the bead of light at the head of a strike dies, against the strike's own fade. */
const HEAD_FADE = 55;
/** How fast a struck fork shimmers as it fades. */
const SHIMMER = 42;
/** How far each fork's strikes are set apart from the next fork's, in strikes. */
const PHASE_SPREAD = 9.7;
/**
 * How pale the paint has to be before the landing flash takes it for
 * cloud, from "not at all" to "wholly": its brightness as the shader
 * sees it (0 black, 1 white). The dark sky is under 0.06, the darker
 * grey of the cloud 0.09 and its paler grey 0.2 and up.
 */
const CLOUD_FROM = 0.05;
const CLOUD_TO = 0.2;
/** The white-blue the flash adds to cloud besides brightening it, so its darkest grey lifts too. */
const CLOUD_WASH = 0.07;
/**
 * A fork that is struck is FATTER than the quiet line painted under it:
 * its white heart takes in the nearest of its own light as well (the
 * map's alpha is 1 on the line and about 0.5 a texel outside it). A
 * thin line that only changes from pale to white is not seen on a die
 * the size of a fingertip; one that doubles in width is.
 */
const CORE_FROM = 0.5;
const CORE_TO = 0.85;

/**
 * How bright a fork is `cycle` of the way through a strike (0..1) at a
 * texel `along` it (0 at the root, 1 at the tips). Dark until the light
 * has run that far; then a bright bead as it arrives, and a shimmering
 * fade. The shader does the same sum (STRIKE below).
 */
export function thunderStrikeAt(cycle: number, along: number): number {
  const since = cycle - along * T.runShare;
  if (since < 0) return 0;
  return Math.exp(-since * T.fade) * (0.75 + 0.25 * Math.cos(since * SHIMMER)) + 0.6 * Math.exp(-since * HEAD_FADE);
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

/** Where fork `i`'s strikes sit against the clock, 0..1: what the map carries in green. */
export function thunderPhase(i: number): number {
  return (i + 1) / (THUNDER_FORKS.length + 1);
}

let lastSeconds = NaN;
let rolling = false;

/**
 * Works out the frame's three numbers. Registered by DieMesh while a
 * Thunder die is out. Allocates nothing: it only writes numbers.
 */
export const THUNDER_TICK: SceneryTick = (seconds) => {
  THUNDER_TIME.value = seconds % CLOCK_WRAP;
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
};

/** A die is tumbling this frame: the forks crackle. Said every frame it is true. */
export function thunderRolling(): void {
  rolling = true;
}

/** A die has just landed: every fork flashes at once, then fades over `flareSeconds`. */
export function thunderLanded(): void {
  THUNDER_FLARE.value = 1;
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
        const centre = thunderForkAt(P);
        if (!centre) continue;
        // Nothing on the rim round the sticker, nor under it: the paint
        // puts the rim over the fork there, and so must the light.
        const u = P[0] * F.u[0] + P[1] * F.u[1] + P[2] * F.u[2];
        const v = P[0] * F.v[0] + P[1] * F.v[1] + P[2] * F.v[2];
        const clear = Math.max(0, Math.min(1, (Math.hypot(u, v) - rim) / 1.5));
        // The edges of the line and of its light are supersampled so
        // they are soft; "how far along" and "which fork" are read at
        // the texel's centre, where they are exact.
        let line = 0;
        let glow = 0;
        for (let sy = 0; sy < SS; sy++) {
          for (let sx = 0; sx < SS; sx++) {
            const f = thunderForkAt(at(x + (sx + 0.5) / SS - 0.5, y + (sy + 0.5) / SS - 0.5));
            if (!f) continue;
            line += forkLine(f);
            glow += forkGlow(f);
          }
        }
        const i = (y * SIZE + x) * 4;
        data[i] = Math.round(centre.along * 255);
        data[i + 1] = Math.round(thunderPhase(centre.fork) * 255);
        data[i + 2] = Math.round((line / (SS * SS)) * clear * 255);
        data[i + 3] = Math.round((glow / (SS * SS)) * clear * 255);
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

const DECLARE = `uniform float uThunderTime;
uniform float uThunderRoll;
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

/**
 * Light the forks. For the fork a texel is on: which strike the clock
 * is in and how far through it; whether the fork fires in this strike
 * (always the same answer for the same strike, so the whole fork agrees
 * from root to tip and from side to side of the die); the light run
 * out from the root and fading behind (thunderStrikeAt); the landing
 * flash on top (thunderFlashAt). The landing flash first BRIGHTENS
 * the cloud, as lightning inside one does: cloud is the pale part of
 * the paint, so how pale a texel is says how much cloud it is, and the
 * dark sky between is only lifted a little. Brightened, not painted
 * over: its pale tops go white and the grey under them keeps its
 * shape (turned toward one white, a cloud became a white pill). Then
 * the light round a fork is added, white-blue, spread wider than it
 * is painted (the square root of the map's alpha: a root and not a
 * power, because a power of nought is the one thing a phone's shader
 * compiler may answer as it likes); and the line itself, fattened by
 * the nearest of that light, is turned the white-blue of the plan.
 */
const STRIKE = `#include <map_fragment>
#ifdef USE_MAP
{
  vec4 tm = texture2D(uThunderMap, vMapUv);
  float beat = uThunderTime * ${f(T.strikesPerSecond)} + tm.g * ${f(PHASE_SPREAD)};
  float strike = floor(beat);
  float cycle = beat - strike;
  float dice = fract(sin(strike * 12.9898 + tm.g * 78.233) * 43758.5453);
  float fires = mix(step(dice, ${f(T.idleChance)}) * ${f(T.idleGain)}, step(dice, ${f(T.rollChance)}), uThunderRoll);
  float since = cycle - tm.r * ${f(T.runShare)};
  float lit = step(0.0, since) * (exp(-since * ${f(T.fade)}) * (0.75 + 0.25 * cos(since * ${f(SHIMMER)})) + 0.6 * exp(-since * ${f(HEAD_FADE)}));
  float flash = uThunderFlare * (0.75 + 0.7 * exp(-abs(tm.r - (1.0 - uThunderFlare) * 1.3) * 7.0));
  float light = min(1.5, fires * lit + flash);
  float burst = uThunderFlare * uThunderFlare;
  float pale = dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722));
  float cloud = smoothstep(${f(CLOUD_FROM)}, ${f(CLOUD_TO)}, pale);
  diffuseColor.rgb *= 1.0 + cloud * burst * ${f(T.cloudFlash)};
  diffuseColor.rgb += vec3(0.55, 0.68, 1.0) * burst * (${f(T.cloudLift)} + cloud * ${f(CLOUD_WASH)});
  diffuseColor.rgb += vec3(0.5, 0.68, 1.0) * sqrt(tm.a) * light * ${f(T.glowGain)};
  float core = max(tm.b, smoothstep(${f(CORE_FROM)}, ${f(CORE_TO)}, tm.a));
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(${LIT}), core * min(1.0, light) * ${f(T.coreGain)});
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
      shader.uniforms.uThunderTime = THUNDER_TIME;
      shader.uniforms.uThunderRoll = THUNDER_ROLL;
      shader.uniforms.uThunderFlare = THUNDER_FLARE;
      shader.uniforms.uThunderMap = { value: glowMap };
      shader.fragmentShader = shader.fragmentShader
        .replace('void main() {', DECLARE)
        .replace('#include <map_fragment>', STRIKE);
    };
    // Every side compiles to the one program; the map is a uniform.
    material.customProgramCacheKey = () => 'die-thunder-glow';
    return material;
  });
}
