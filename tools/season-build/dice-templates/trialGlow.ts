import * as THREE from 'three';
import { cachedTexture, paintNow, RowPainting, rowJob } from '../arena/textureCache';
import type { SceneryTick } from '../arena/sceneryClock';
import { TUNING } from '../game/tuning';
import { createDieFaceTextures, cubeNoise, dieFaceSampler, sheetToCube } from './patterns';
import { trialForkAt } from './paintTrial';

/** TRIAL: light running along the painted fork, by the Circuit Board's trick. */
const SIZE = 64;
const T = TUNING.trialdie;

const TRIAL_TIME = { value: 0 };
const TRIAL_FLARE = { value: 0 };
let lastSeconds = NaN;

/** Registered by DieMesh while a Trial die is out. Allocates nothing. */
export const TRIAL_TICK: SceneryTick = (seconds) => {
  TRIAL_TIME.value = seconds;
  const dt = Number.isNaN(lastSeconds) ? 0 : Math.min(0.1, Math.max(0, seconds - lastSeconds));
  lastSeconds = seconds;
  if (TRIAL_FLARE.value > 0) TRIAL_FLARE.value = Math.max(0, TRIAL_FLARE.value - dt / T.flareSeconds);
};

/** A die has just landed: every fork flashes at once, then fades. */
export function trialLanded(): void {
  TRIAL_FLARE.value = 1;
}

export function trialGlowTexture(face: number): THREE.Texture {
  return cachedTexture(`die:trial-glow:${face}`, () => paintNow(trialGlowPainting(face)));
}

/** The same map a row at a time, for the warm-up (warmPreviews.ts). */
export function trialGlowJob(face: number): { step(): boolean } | null {
  return rowJob(`die:trial-glow:${face}`, () => trialGlowPainting(face));
}

function trialGlowPainting(face: number): RowPainting {
  const data = new Uint8Array(SIZE * SIZE * 4);
  const at = dieFaceSampler((sx, sy) => sheetToCube(sx, sy), face);
  return {
    rows: SIZE,
    row(y) {
      for (let x = 0; x < SIZE; x++) {
        const f = trialForkAt(at(x, y), cubeNoise);
        const i = (y * SIZE + x) * 4;
        data[i] = Math.round(f.along * 255);
        data[i + 3] = Math.round(Math.max(0, 1 - Math.max(0, f.off - 1) / 2) * 255);
      }
    },
    done: () => {
      const texture = new THREE.DataTexture(data, SIZE, SIZE);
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

const DECLARE = `uniform float uTrialTime;
uniform float uTrialFlare;
uniform sampler2D uTrialMap;
void main() {`;

const GLOW = `#include <map_fragment>
#ifdef USE_MAP
{
  vec4 tm = texture2D(uTrialMap, vMapUv);
  float behind = fract(uTrialTime * ${T.lapsPerSecond.toFixed(4)} - tm.r);
  diffuseColor.rgb += vec3(0.85, 0.91, 1.0) * tm.a * (exp(-behind * 9.0) + uTrialFlare);
}
#endif`;

export function glowingTrialMaterials(shade: THREE.MeshBasicMaterialParameters, body: string): THREE.MeshBasicMaterial[] {
  return createDieFaceTextures('trialdie', body, body).map((map, face) => {
    const material = new THREE.MeshBasicMaterial({ map, ...shade });
    const glowMap = trialGlowTexture(face);
    material.onBeforeCompile = (shader) => {
      shader.uniforms.uTrialTime = TRIAL_TIME;
      shader.uniforms.uTrialFlare = TRIAL_FLARE;
      shader.uniforms.uTrialMap = { value: glowMap };
      shader.fragmentShader = shader.fragmentShader
        .replace('void main() {', DECLARE)
        .replace('#include <map_fragment>', GLOW);
    };
    // Every side compiles to the one program; the map is a uniform.
    material.customProgramCacheKey = () => 'die-trial-glow';
    return material;
  });
}
