import * as THREE from 'three';
import { cachedTexture, paintNow, RowPainting, rowJob } from '../arena/textureCache';
import type { SceneryTick } from '../arena/sceneryClock';
import { TUNING } from '../game/tuning';
import { createDieFaceTextures, dieFaceSampler, FACE_FRAMES, sheetToCube, STICKER_FRACTION } from './patterns';
import { goldCover, knightGoldAt } from './paintKnight';

/**
 * The Knight dice, in the light: polished steel that catches the light
 * in flashes while a die rolls, and a shine that runs once round the
 * gold belt where it lands. Season "Shield & Scale"
 * (docs/seasons-3-to-8.md), built 13 Dec 2026.
 *
 * The shell is painted once (paintKnight.ts): steel plates, rivets, a
 * gold belt with a crest on every side. Repainting it every frame to
 * move a highlight would cost more than the rest of the board
 * together, so this is the Circuit Board's trick (circuitPulse.ts) and
 * the Thunder dice's (thunderGlow.ts): paint once, let the GPU do the
 * lighting.
 *
 * What is painted once is a LIGHT MAP of each side, four numbers a
 * texel. Two say where round the belt the texel is (as the cosine and
 * sine of its angle round the die, so that the number does not jump
 * where the angle goes round from the end to the beginning). One says
 * how much of the texel is gold. One says where the texel is ACROSS
 * THE DIE, from one corner to the corner opposite: a flash is a streak
 * of light that crosses the die that way. All four are measured on the
 * die and not on its sides, so the map agrees on both sides of every
 * edge, exactly as the paint does.
 *
 * WHEN the steel flashes is worked out here, in JavaScript, once a
 * frame. Time is cut into beats; a whole-number hash of the beat says
 * whether the steel catches the light on it, how late into it, and
 * which way the streak crosses, so the gaps are uneven (light off a
 * turning thing, not a lighthouse), every phone agrees,
 * tests/diceKnight.test.ts can count the flashes, and diceKnight.ts
 * can stand a glint off the die on the same beat. The shader only
 * draws it.
 *
 * A FLASH IS A STREAK, AND STEEL IS WHAT IT LIGHTS. The pale backs of
 * the plates, the lips and the rivets go white where the streak is;
 * the dark lines between the plates stay dark, which is what keeps it
 * a suit of armor with light on it and not a white cube. The gold is
 * lit by it too, a little.
 *
 * THE SHINE ON THE BELT is one bright head with a tail behind it that
 * runs once round the whole belt, crests and all, in `lapSeconds`, the
 * belt lifted a little while it runs. One lap a landing.
 *
 * NO STROBE. A flash crosses in under a third of a second, and there
 * are about three a second on a rolling die and hardly any on one at
 * rest. The game is for five-year-olds.
 *
 * The six color stickers are separate pieces floating above the shell
 * (DieMesh), so none of this can reach them.
 *
 * Looks only. Nothing here reaches the physics or the settle rule.
 */

const T = TUNING.knight;
const SIZE = 64;

/** What the shader reads each frame. Shared by both dice. */
/** The streak: where across the die it is (0..1, and past either end when there is none), and how strong. */
export const KNIGHT_SWEEP = { value: new THREE.Vector2(-9, 0) };
/** The shine: the cosine and sine of where round the belt its head is, and how strong. */
export const KNIGHT_SHINE = { value: new THREE.Vector3(1, 0, 0) };
/** How hard the dice are rolling, 0 to 1: what turns the rare glint of a die at rest into flashes. */
export const KNIGHT_ROLL = { value: 0 };

/**
 * The way a flash crosses the die: from one corner toward the corner
 * opposite, and deliberately NOT along the diagonal the plates ring,
 * so the streak cuts across the plates and is seen to move over them.
 */
const ACROSS: readonly [number, number, number] = (() => {
  const v = [0.74, -0.38, 0.55];
  const l = Math.hypot(v[0], v[1], v[2]);
  return [v[0] / l, v[1] / l, v[2] / l] as const;
})();
/** The furthest any point of the die is along that line, in texels: what turns a place into 0..1. */
const REACH = (Math.abs(ACROSS[0]) + Math.abs(ACROSS[1]) + Math.abs(ACROSS[2])) * (SIZE / 2);

/** Where a point of the die is across it, 0..1: what the map carries in blue. */
export function knightAcross(P: readonly number[]): number {
  return 0.5 + (P[0] * ACROSS[0] + P[1] * ACROSS[1] + P[2] * ACROSS[2]) / (2 * REACH);
}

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

/** The flash of one moment. */
export interface KnightFlash {
  /** Which beat of the clock this is. */
  beat: number;
  /** Where across the die the streak is, 0..1 (a little past either end as it comes and goes). */
  at: number;
  /** How strong it is: 0 when the steel does not catch the light on this beat, or not yet, or no longer. */
  gain: number;
}
const FLASH: KnightFlash = { beat: 0, at: 0, gain: 0 };
/** How far past each end of the die the streak starts and stops, so it comes on and goes off the die whole. */
const OVERRUN = 0.3;

/**
 * The flash at `seconds` on the board's clock, while the dice are
 * rolling `roll` hard (0 at rest, 1 tumbling). Always the same answer
 * for the same moment. Writes into one object, reused: this runs every
 * frame.
 */
export function knightFlash(seconds: number, roll: number): KnightFlash {
  const at = seconds * T.glintsPerSecond;
  const beat = Math.floor(at);
  const dice = hash(beat, 5);
  const idle = dice < T.idleChance ? T.idleGain : 0;
  const rolling = dice < T.rollChance ? 1 : 0;
  const since = (at - beat - hash(beat, 31) * T.glintJitter) / T.glintsPerSecond;
  const t = since / T.sweepSeconds;
  const on = t >= 0 && t <= 1;
  // One way across on some beats and back the other way on others.
  const way = hash(beat, 77) < 0.5 ? t : 1 - t;
  FLASH.beat = beat;
  FLASH.at = -OVERRUN + way * (1 + 2 * OVERRUN);
  FLASH.gain = on ? idle + (rolling - idle) * roll : 0;
  return FLASH;
}

/** How much of the streak's light a texel `across` the die has, while the streak is at `at`. The shader does the same sum. */
export function knightStreakAt(at: number, across: number): number {
  const d = (across - at) / T.sweepWidth;
  return Math.exp(-d * d);
}

/**
 * How bright the shine makes the gold at the angle `phi` round the
 * die, while its head is at the angle `head`: full at the head, a tail
 * behind it (the head runs toward greater angles), nothing ahead. The
 * shader does the same sum from the cosines and sines.
 */
export function knightShineAt(head: number, phi: number): number {
  const along = Math.cos(phi - head);
  const behind = Math.sin(phi - head) < 0 ? 1 : 0;
  const ramp = (from: number, to: number, v: number) => {
    const k = Math.max(0, Math.min(1, (v - from) / (to - from)));
    return k * k * (3 - 2 * k);
  };
  return Math.max(ramp(0.8, 1, along), behind * ramp(-0.2, 1, along) * T.shineTail);
}

/** How strong the shine is `lap` of the way round (0 the moment a die lands, 1 home again): up at once, and off as it comes home. */
export function knightShineGain(lap: number): number {
  if (lap < 0 || lap >= 1) return 0;
  return Math.min(1, lap / 0.06) * Math.min(1, (1 - lap) / 0.2);
}

let lastSeconds = NaN;
let rolling = false;
/** The beat the last flash began on, and how many flashes of a rolling die have begun in all. */
let begun = -1;
let flashed = 0;
/** How far round the shine is, 0..1; 1 and over when there is none. */
let lap = 1;
/** Where round the belt a lap starts: a crest. */
const LAP_FROM = -Math.PI / 2;

/**
 * Works out the frame's numbers. Registered by DieMesh while a Knight
 * die is out. Allocates nothing: it only writes numbers.
 */
export const KNIGHT_TICK: SceneryTick = (seconds) => {
  // A jump (the first frame, the board starting again after a menu)
  // counts as no time at all.
  const dt = Number.isNaN(lastSeconds) ? 0 : Math.min(0.1, Math.max(0, seconds - lastSeconds));
  lastSeconds = seconds;
  // The flashes come up fast while a die says it is rolling and die
  // away when none has said so since the last frame: an effect that is
  // thrown away mid-roll cannot leave the steel flashing for ever.
  KNIGHT_ROLL.value = rolling
    ? Math.min(1, KNIGHT_ROLL.value + dt / T.riseSeconds)
    : Math.max(0, KNIGHT_ROLL.value - dt / T.calmSeconds);
  rolling = false;
  const f = knightFlash(seconds, KNIGHT_ROLL.value);
  KNIGHT_SWEEP.value.set(f.gain > 0 ? f.at : -9, f.gain);
  // A flash of a ROLLING die that has just begun is counted, once, for
  // the glint that stands off the die (diceKnight.ts). The faint one of
  // a die at rest brings none.
  if (f.gain > 0 && f.beat !== begun) {
    begun = f.beat;
    if (f.gain > T.idleGain) flashed++;
  }
  if (lap < 1) lap = Math.min(1, lap + dt / T.lapSeconds);
  const head = LAP_FROM + lap * Math.PI * 2;
  KNIGHT_SHINE.value.set(Math.cos(head), Math.sin(head), knightShineGain(lap));
};

/** A die is tumbling this frame: the steel flashes. Said every frame it is true. */
export function knightRolling(): void {
  rolling = true;
}

/** How many flashes of a rolling die have begun since the game started: when it goes up, the steel has just caught the light. */
export function knightFlashed(): number {
  return flashed;
}

/**
 * A die has just come down: the shine sets off round the belt. The
 * first die of a throw always starts it. A second die coming down
 * while it is still early in its lap shares that lap; later than
 * `lapAgain` of the way round, it is sent round again, so the second
 * die has a whole lap of its own.
 */
export function knightLanded(first = true): void {
  if (first || lap > T.lapAgain) lap = 0;
}

/** How far round the shine is, 0..1 (1: there is none). For the tests. */
export function knightLap(): number {
  return lap;
}

/**
 * The light map of one side, as a texture: the cosine of the angle
 * round the die in red and its sine in alpha, how much gold in green,
 * where across the die in blue. Cut from the die exactly as the paint
 * is (dieFaceSampler), so it lines up with the paint texel for texel.
 */
export function knightGlowTexture(face: number): THREE.Texture {
  return cachedTexture(`die:knight-glow:${face}`, () => paintNow(knightGlowPainting(face)));
}

/** The same map a row at a time, for the warm-up (warmPreviews.ts). */
export function knightGlowJob(face: number): { step(): boolean } | null {
  return rowJob(`die:knight-glow:${face}`, () => knightGlowPainting(face));
}

/** One texel of the map, as four bytes. */
export function knightGlowTexel(P: readonly number[], rim: number, F: { u: readonly number[]; v: readonly number[] }): [number, number, number, number] {
  const gold = knightGoldAt(P);
  // No gold under the sticker or on the collar round it: the paint puts
  // the collar over the belt there, and so must the light.
  const u = P[0] * F.u[0] + P[1] * F.u[1] + P[2] * F.u[2];
  const v = P[0] * F.v[0] + P[1] * F.v[1] + P[2] * F.v[2];
  const clear = Math.max(0, Math.min(1, (Math.hypot(u, v) - rim) / 1.2));
  return [
    Math.round((0.5 + 0.5 * Math.cos(gold.phi)) * 255),
    Math.round(goldCover(gold) * clear * 255),
    Math.round(Math.max(0, Math.min(1, knightAcross(P))) * 255),
    Math.round((0.5 + 0.5 * Math.sin(gold.phi)) * 255),
  ];
}

/** Where the sticker's collar ends, in texels from the middle of a side: no gold is lit inside it. */
const COLLAR_OUT = STICKER_FRACTION * SIZE + 4.4;

function knightGlowPainting(face: number): RowPainting {
  const data = new Uint8Array(SIZE * SIZE * 4);
  const at = dieFaceSampler((sx, sy) => sheetToCube(sx, sy), face);
  const F = FACE_FRAMES[face];
  return {
    rows: SIZE,
    row(y) {
      for (let x = 0; x < SIZE; x++) {
        const texel = knightGlowTexel(at(x, y), COLLAR_OUT, F);
        const i = (y * SIZE + x) * 4;
        data[i] = texel[0];
        data[i + 1] = texel[1];
        data[i + 2] = texel[2];
        data[i + 3] = texel[3];
      }
    },
    done: () => {
      const texture = new THREE.DataTexture(data, SIZE, SIZE);
      // Data, not color: read back exactly as written. No mipmaps, which
      // would average the angle across texels that are far apart.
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

const DECLARE = `uniform vec2 uKnightSweep;
uniform vec3 uKnightShine;
uniform sampler2D uKnightMap;
void main() {`;

const f = (n: number) => n.toFixed(4);
/** A color as the shader counts it: the paint is stored as sRGB and worked on as light. */
const light = (hex: number[]) =>
  hex
    .map((v) => {
      const c = v / 255;
      return f(c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
    })
    .join(', ');
/** Steel at the middle of a flash: nearly white, a little cool. */
const STEEL_LIT = light([0xf7, 0xfa, 0xfc]);
/** The gold where the shine's head is: pale gold, #f4e3ae, never the Yellow of a face. */
const GOLD_LIT = light([0xf4, 0xe3, 0xae]);

/**
 * Light the steel and the gold.
 *
 * THE FLASH: how near the streak a texel is (blue against where the
 * streak is now), as a bell. Polished steel is the pale part of the
 * paint, so how pale a texel is says how much it catches: the backs of
 * the plates, the lips and the rivets are lifted and, at the middle of
 * the streak, turned white; the dark lines between the plates get only
 * a breath of it.
 *
 * THE SHINE: the texel's place round the belt is a direction (red and
 * alpha), and so is the head's. Their dot is the cosine of the angle
 * between them and their cross its sine, which says ahead or behind:
 * so there is a bright head, a tail behind it and nothing in front,
 * with no angle ever worked out. Only gold is lit (green).
 */
const LIGHT_GLSL = `#include <map_fragment>
#ifdef USE_MAP
{
  vec4 km = texture2D(uKnightMap, vMapUv);
  float pale = dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722));
  float polish = smoothstep(${f(T.polishFrom)}, ${f(T.polishTo)}, pale);
  float off = (km.b - uKnightSweep.x) / ${f(T.sweepWidth)};
  float streak = uKnightSweep.y * exp(-off * off);
  diffuseColor.rgb += vec3(0.78, 0.87, 1.0) * streak * (${f(T.steelLift)} + polish * ${f(T.steelGain)});
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(${STEEL_LIT}), min(1.0, streak * streak * polish * ${f(T.steelCore)}) * (1.0 - km.g));
  vec2 where = km.ra * 2.0 - 1.0;
  where /= max(0.001, length(where));
  float along = dot(where, uKnightShine.xy);
  float behind = step(where.y * uKnightShine.x - where.x * uKnightShine.y, 0.0);
  float shine = max(smoothstep(0.8, 1.0, along), behind * smoothstep(-0.2, 1.0, along) * ${f(T.shineTail)});
  float gold = km.g * uKnightShine.z;
  diffuseColor.rgb *= 1.0 + gold * ${f(T.beltLift)};
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(${GOLD_LIT}), min(1.0, gold * shine * ${f(T.shineGain)}));
}
#endif`;

/**
 * Six materials for a Knight die: the painted armor as the map, with
 * the flashes and the shine lit on it on the shared clock.
 */
export function glowingKnightMaterials(shade: THREE.MeshBasicMaterialParameters, body: string): THREE.MeshBasicMaterial[] {
  return createDieFaceTextures('knight', body, body).map((map, face) => {
    const material = new THREE.MeshBasicMaterial({ map, ...shade });
    const glowMap = knightGlowTexture(face);
    material.onBeforeCompile = (shader) => {
      shader.uniforms.uKnightSweep = KNIGHT_SWEEP;
      shader.uniforms.uKnightShine = KNIGHT_SHINE;
      shader.uniforms.uKnightMap = { value: glowMap };
      shader.fragmentShader = shader.fragmentShader
        .replace('void main() {', DECLARE)
        .replace('#include <map_fragment>', LIGHT_GLSL);
    };
    // Every side compiles to the one program; the map is a uniform.
    material.customProgramCacheKey = () => 'die-knight-glow';
    return material;
  });
}
