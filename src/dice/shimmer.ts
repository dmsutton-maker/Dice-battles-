import * as THREE from 'three';
import type { SceneryTick } from '../arena/sceneryClock';
import { createDieFaceTextures } from './patterns';

/**
 * The season dice's moving pictures (24 Dec 2026).
 *
 * David, 24 Dec 2026: "for any new dice you create if there is a way to
 * add moving graphics of any kind like you did for the fire or the fish."
 * The ten dice of Seasons 9 to 13 already shed particles and send a ring
 * out where they land (diceCoral.ts and the rest). This puts movement ON
 * the dice too, the way the fish swim on theirs.
 *
 * The same trick as the Fireworks and the Neon: paint once, let the GPU
 * do the moving. A die's sides are painted pixel by pixel in JavaScript
 * and are never painted again. Here the shader finds the parts of the
 * picture that are the die's accent colour (the polyps on the coral, the
 * brass of the clockwork, the gold of the nugget) and adds a little
 * light to just those, in a slow wave that travels round the die or in
 * soft twinkles that come and go. No new picture is made, so no new
 * memory is spent.
 *
 * WHERE it is on the die comes from the die's own position (a varying
 * of the box's vertex), not from a side's picture, so a wave leaving one
 * side comes on at the next with no seam.
 *
 * NO STROBE. Light is only ever ADDED to the paint, slowly: nothing
 * runs faster than half a cycle a second, nothing is stronger than
 * `MAX_STRENGTH`, and nothing blinks. The game is for five-year-olds.
 * The six color stickers are separate pieces above the shell (DieMesh),
 * so none of this can reach them.
 *
 * It rides the board's own clock (sceneryClock.ts) and holds still when
 * the board stops. Looks only: nothing here reaches the physics or the
 * settle rule.
 */

export interface Shimmer {
  /** The painted color the light is added to: any texel near it glows. */
  accent: string;
  /** The color of the light added. */
  glow: string;
  /** How near the accent a texel has to be (a distance in linear RGB, 0..1). */
  reach: number;
  /** 'wave' sweeps round the die; 'twinkle' comes and goes in small patches. */
  mode: 'wave' | 'twinkle';
  /** Cycles a second. Times 600 must be a whole number, so the clock's wrap is invisible. */
  speed: number;
  /** How much light is added at its brightest, 0..1. */
  strength: number;
}

/** Nothing faster than this, in cycles a second. */
export const MAX_SPEED = 0.5;
/** Nothing stronger than this. */
export const MAX_STRENGTH = 0.6;
/** The clock wraps here, in seconds. */
export const CLOCK_WRAP = 600;

/** The ten dice of Seasons 9 to 13 and the six event gems, by pattern id. */
export const SHIMMERS: Record<string, Shimmer> = {
  coral: { accent: '#79c4be', glow: '#c8fff0', reach: 0.22, mode: 'wave', speed: 0.2, strength: 0.4 },
  jellyfish: { accent: '#7fd6e8', glow: '#c8fbff', reach: 0.26, mode: 'wave', speed: 0.15, strength: 0.5 },
  clockwork: { accent: '#c8a45a', glow: '#ffe9a8', reach: 0.18, mode: 'twinkle', speed: 0.3, strength: 0.4 },
  chalk: { accent: '#e8a0b4', glow: '#ffd8e4', reach: 0.18, mode: 'twinkle', speed: 0.25, strength: 0.4 },
  scarecrow: { accent: '#d9b878', glow: '#fff0b8', reach: 0.16, mode: 'twinkle', speed: 0.25, strength: 0.3 },
  ghost: { accent: '#8ea0e0', glow: '#d8e0ff', reach: 0.24, mode: 'wave', speed: 0.15, strength: 0.5 },
  nugget: { accent: '#d4a22a', glow: '#fff2b0', reach: 0.2, mode: 'twinkle', speed: 0.4, strength: 0.5 },
  sheriff: { accent: '#c8ccd0', glow: '#ffffff', reach: 0.14, mode: 'twinkle', speed: 0.3, strength: 0.35 },
  knit: { accent: '#c8a040', glow: '#ffe9a0', reach: 0.2, mode: 'wave', speed: 0.2, strength: 0.35 },
  snowman: { accent: '#c4d4ec', glow: '#ffffff', reach: 0.2, mode: 'twinkle', speed: 0.3, strength: 0.5 },
  // The six event gems (24 Dec 2026): the polish on each stone catches the light. Their accent is the stone's own highlight (its ink).
  emerald: { accent: '#d8fff0', glow: '#9dffd0', reach: 0.3, mode: 'wave', speed: 0.2, strength: 0.4 },
  obsidian: { accent: '#cfc8ff', glow: '#c8b8ff', reach: 0.3, mode: 'wave', speed: 0.15, strength: 0.45 },
  tigereye: { accent: '#ffe9bf', glow: '#ffd070', reach: 0.3, mode: 'wave', speed: 0.25, strength: 0.4 },
  labradorite: { accent: '#bfeaff', glow: '#ffe6a0', reach: 0.3, mode: 'wave', speed: 0.3, strength: 0.45 },
  turquoise: { accent: '#e0fffc', glow: '#a0fff4', reach: 0.3, mode: 'twinkle', speed: 0.3, strength: 0.4 },
  garnet: { accent: '#ffd9df', glow: '#ff9aa8', reach: 0.3, mode: 'twinkle', speed: 0.25, strength: 0.45 },
};

/** The clock the shader reads. Shared by every shimmering dice. */
export const SHIMMER_TIME = { value: 0 };

/** Registered by DieMesh while a season dice is out. Allocates nothing. */
export const SHIMMER_TICK: SceneryTick = (seconds) => {
  SHIMMER_TIME.value = seconds % CLOCK_WRAP;
};

const VERTEX_DECLARE = 'varying vec3 vShimmerPos;\n#include <common>';
const VERTEX_SET = '#include <begin_vertex>\nvShimmerPos = position;';
const FRAGMENT_DECLARE = `uniform float uShimmerTime;
uniform vec3 uShimmerAccent;
uniform vec3 uShimmerGlow;
uniform float uShimmerReach;
uniform float uShimmerMode;
uniform float uShimmerSpeed;
uniform float uShimmerStrength;
varying vec3 vShimmerPos;
void main() {`;
/**
 * Add the light. Where a texel is (nearly) the accent color: a wave
 * along the die's own position, or a patch-by-patch twinkle, each slow
 * and smooth. Squares are written as products: a power is the one thing
 * a phone's shader compiler may answer as it likes.
 */
const FRAGMENT_GLOW = `#include <map_fragment>
#ifdef USE_MAP
{
  float near = 1.0 - smoothstep(uShimmerReach * 0.4, uShimmerReach, distance(diffuseColor.rgb, uShimmerAccent));
  float turn = uShimmerTime * uShimmerSpeed * 6.2831853;
  float wave = 0.5 + 0.5 * sin(turn - dot(vShimmerPos, vec3(5.0, 7.0, 3.0)));
  vec3 cell = floor(vShimmerPos * 12.0);
  float seed = fract(sin(dot(cell, vec3(12.9898, 78.233, 37.719))) * 43758.5453);
  float tw = 0.5 + 0.5 * sin(turn + seed * 6.2831853);
  float w = mix(wave, tw * tw * tw, uShimmerMode);
  diffuseColor.rgb += uShimmerGlow * near * w * uShimmerStrength;
}
#endif`;

/**
 * Six materials for a season dice: the painted sides as the map, the
 * accent lit by the shared clock. `shade` is DieMesh's own material
 * parameters.
 */
export function shimmeringMaterials(
  pattern: Parameters<typeof createDieFaceTextures>[0],
  shade: THREE.MeshBasicMaterialParameters,
  body: string,
  ink: string,
): THREE.MeshBasicMaterial[] {
  const s = SHIMMERS[pattern];
  return createDieFaceTextures(pattern, body, ink).map((map) => {
    const material = new THREE.MeshBasicMaterial({ map, ...shade });
    material.onBeforeCompile = (shader) => {
      shader.uniforms.uShimmerTime = SHIMMER_TIME;
      shader.uniforms.uShimmerAccent = { value: new THREE.Color(s.accent) };
      shader.uniforms.uShimmerGlow = { value: new THREE.Color(s.glow) };
      shader.uniforms.uShimmerReach = { value: s.reach };
      shader.uniforms.uShimmerMode = { value: s.mode === 'twinkle' ? 1 : 0 };
      shader.uniforms.uShimmerSpeed = { value: s.speed };
      shader.uniforms.uShimmerStrength = { value: s.strength };
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', VERTEX_DECLARE)
        .replace('#include <begin_vertex>', VERTEX_SET);
      shader.fragmentShader = shader.fragmentShader
        .replace('void main() {', FRAGMENT_DECLARE)
        .replace('#include <map_fragment>', FRAGMENT_GLOW);
    };
    // Every dice compiles to the one program; the numbers are uniforms.
    material.customProgramCacheKey = () => 'die-shimmer';
    return material;
  });
}
