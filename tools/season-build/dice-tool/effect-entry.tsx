import React, { useEffect, useMemo } from 'react';
import { createRoot } from 'react-dom/client';
import { Canvas, useThree } from '@react-three/fiber';
import * as THREE from 'three';
// "@repo" is the game's src folder: the esbuild command aliases it
// (dice-shot.sh), so nothing here names a path on anybody's machine.
import { ARENAS, ArenaId } from '@repo/arena/arenas';
import { SCENERY_LIFE } from '@repo/arena/sceneryClock';
import { fitCamera } from '@repo/demo/cameraFit';
import { DieMesh } from '@repo/dice/DieMesh';
import { createDieEffect, DieEffect, DieEffectId, DieSample } from '@repo/dice/dieEffect';
import { skinById } from '@repo/game/diceSkins';
import { TUNING } from '@repo/game/tuning';

/**
 * A die's EFFECT, pictured: two dice of one skin thrown over a real
 * battlefield, with the skin's own DieEffect (src/dice/dieEffect.ts) run
 * frame by frame exactly as DiceScene runs it, then stopped at a chosen
 * moment so a screenshot can be taken of it.
 *
 * tools/die-preview shows a die at rest with no effect at all, and
 * tools/store-shots shows one in flight only, from the listing's camera.
 * Neither can show a landing. This does, without a phone:
 *
 *   ?skin=gingerbread     any id in diceSkins.ts
 *   ?moment=roll          in the air, two thirds of the way through the throw
 *           land          a tenth of a second after touching down
 *           rest          a second and a half after coming to rest
 *           sink          die 0 a third of a second after going under in the moat
 *   ?cam=close            a three-quarter view of the two dice (default)
 *        game             the game's own camera (fitCamera), the size a player sees
 *   ?arena=castle         the battlefield under them; try a pale one AND a dark one
 *   ?t=2.5                the board clock when the dice are thrown, in seconds,
 *                         for a shell that moves (every tick DieMesh registered
 *                         is run each frame of the throw, as the game runs it)
 *   ?seed=7               the random numbers the effect draws, so a picture can be made again
 *
 * No physics: the flight is a fixed arc. The effect is told only what the
 * scene tells it (where each die is, how fast, which way up, moving or
 * not; thrown, sank), so what it draws here is what it draws on a phone.
 */
const P = new URLSearchParams(location.search);
const SKIN = skinById(P.get('skin') ?? 'gingerbread');
const MOMENT = P.get('moment') ?? 'land';
const CAM = P.get('cam') ?? 'close';
const ARENA = (P.get('arena') ?? 'castle') as ArenaId;
const W = Number(P.get('w') ?? 900);
const H = Number(P.get('h') ?? 640);
const CLOCK = Number(P.get('t') ?? 2.5);

// The effects draw on Math.random; seeded, the same picture comes out twice.
let seed = Number(P.get('seed') ?? 7) >>> 0;
Math.random = () => {
  seed = (seed + 0x6d2b79f5) >>> 0;
  let t = seed;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

const HALF = TUNING.dieSize / 2;
const FRAME = 1 / 60;
/** Where each die leaves the hand and where it comes down. */
const FLIGHTS = [
  { from: [-0.9, HALF + 0.3, 2.3], to: [-0.75, HALF, -0.2], peak: 1.7, spin: [0.23, 0.11, 0.17], rest: [0, 0.35, 0] },
  { from: [0.9, HALF + 0.3, 2.5], to: [0.8, HALF, 0.35], peak: 1.4, spin: [-0.19, 0.21, 0.09], rest: [Math.PI / 2, 0, 0.6] },
] as const;
const FLIGHT_FRAMES = 42;
/** The moat for ?moment=sink: where DiceScene would say the pond is. */
const MOAT = { x: -0.75, z: -0.2 };

function Stage() {
  const { camera, size, viewport, invalidate } = useThree();
  const groups = useMemo(() => FLIGHTS.map(() => new THREE.Group()), []);
  /** Holds the effect's own group; a fresh effect is built for every run. */
  const holder = useMemo(() => new THREE.Group(), []);

  useEffect(() => {
    const cam = camera as THREE.PerspectiveCamera;
    const fx: DieEffect | null = SKIN.effect
      ? createDieEffect(SKIN.effect as DieEffectId, FLIGHTS.length, MOMENT === 'sink' ? MOAT : null)
      : null;
    if (fx) holder.add(fx.group);
    const samples: DieSample[] = FLIGHTS.map((f) => ({
      x: f.from[0], y: f.from[1], z: f.from[2], vx: 0, vy: 0, vz: 0,
      quaternion: new THREE.Quaternion(), moving: false,
    }));
    const spins = FLIGHTS.map((f) => new THREE.Quaternion().setFromEuler(new THREE.Euler(...f.spin)));

    // How far the story runs: frames of flight, then frames on the floor.
    const flight = MOMENT === 'roll' ? Math.round(FLIGHT_FRAMES * 0.66) : FLIGHT_FRAMES;
    const sliding = MOMENT === 'roll' ? 0 : 6;
    const resting = MOMENT === 'rest' ? 90 : 0;

    // The lens first: the effect sizes its sprites from the field of view.
    // Where the camera stands is settled after the story has run, from
    // where the dice ended up.
    if (CAM === 'game') {
      fitCamera(cam, W / H);
    } else {
      cam.fov = 32;
      cam.aspect = W / H;
      cam.updateProjectionMatrix();
    }
    const pointScale = (size.height * viewport.dpr) / (2 * Math.tan(((cam.fov ?? 45) * Math.PI) / 360));

    // One frame of the game: the board's clock first (a shell that moves
    // registered its tick with it when DieMesh mounted: fish, circuit,
    // neon, ocean, and any new one), then the effect, as DiceScene does.
    let time = 0;
    const tick = () => {
      for (const run of SCENERY_LIFE) run(CLOCK + time);
      fx?.update(FRAME, time, samples, pointScale);
      time += FRAME;
    };
    fx?.thrown(samples);
    for (let k = 1; k <= flight; k++) {
      const u = k / FLIGHT_FRAMES;
      FLIGHTS.forEach((f, i) => {
        const s = samples[i];
        const x = f.from[0] + (f.to[0] - f.from[0]) * u;
        const z = f.from[2] + (f.to[2] - f.from[2]) * u;
        const y = f.from[1] + (f.to[1] - f.from[1]) * u + 4 * f.peak * u * (1 - u);
        s.vx = (x - s.x) / FRAME; s.vy = (y - s.y) / FRAME; s.vz = (z - s.z) / FRAME;
        s.x = x; s.y = y; s.z = z;
        s.quaternion.multiply(spins[i]);
        s.moving = true;
      });
      tick();
    }
    // Skidding to a stop: on the floor, still moving, slower each frame.
    for (let k = 0; k < sliding; k++) {
      FLIGHTS.forEach((f, i) => {
        const s = samples[i];
        s.vx *= 0.5; s.vy = 0; s.vz *= 0.5;
        s.x += s.vx * FRAME; s.z += s.vz * FRAME; s.y = HALF;
        s.moving = true;
      });
      tick();
    }
    if (MOMENT === 'sink') {
      // Die 0 goes under where it came down, as DiceScene tells the effect.
      const s = samples[0];
      fx?.sank(0, s.x, s.z);
      for (let k = 0; k < 20; k++) {
        s.y -= 1.6 * FRAME; s.vy = -1.6; s.moving = true;
        samples[1].moving = false; samples[1].vx = samples[1].vz = 0;
        tick();
      }
    }
    // At rest: flat, a colour up, nothing moving.
    for (let k = 0; k < resting; k++) {
      FLIGHTS.forEach((f, i) => {
        const s = samples[i];
        s.vx = s.vy = s.vz = 0;
        s.moving = false;
        s.quaternion.setFromEuler(new THREE.Euler(...f.rest));
      });
      tick();
    }

    if (CAM !== 'game') {
      const cx = (samples[0].x + samples[1].x) / 2;
      const cy = (samples[0].y + samples[1].y) / 2 - (MOMENT === 'roll' ? 0.25 : 0.1);
      const cz = (samples[0].z + samples[1].z) / 2;
      cam.position.set(cx, cy + 3.3, cz + 4.8);
      cam.lookAt(cx, cy, cz);
    }
    cam.updateMatrixWorld(true);
    samples.forEach((s, i) => {
      groups[i].position.set(s.x, fx && MOMENT === 'sink' && i === 0 ? fx.heldAt(0) ?? s.y : s.y, s.z);
      groups[i].quaternion.copy(s.quaternion);
    });
    for (const run of SCENERY_LIFE) run(CLOCK + time);
    invalidate();
    const done = setTimeout(() => {
      (window as unknown as { __ready: boolean }).__ready = true;
    }, 1200);
    return () => {
      clearTimeout(done);
      if (fx) {
        holder.remove(fx.group);
        fx.dispose();
      }
    };
  }, [camera, groups, holder, invalidate, size.height, viewport.dpr]);

  const arena = ARENAS[ARENA];
  const l = arena.lighting;
  const Arena = arena.Component;
  return (
    <>
      <hemisphereLight args={[l.hemisphere.sky, l.hemisphere.ground, l.hemisphere.intensity]} />
      <directionalLight position={l.key.position} intensity={l.key.intensity} color={l.key.color} />
      <directionalLight position={l.fill.position} intensity={l.fill.intensity} color={l.fill.color} />
      <Arena />
      {groups.map((group, i) => (
        <primitive key={i} object={group}>
          <DieMesh bodyColor={SKIN.body} pattern={SKIN.pattern} patternInk={SKIN.ink} />
        </primitive>
      ))}
      {FLIGHTS.map((f, i) => (
        // The game's blob shadow, where the die comes down.
        <mesh key={`s${i}`} rotation={[-Math.PI / 2, 0, 0]} position={[f.to[0], 0.02, f.to[2]]} visible={MOMENT !== 'roll'}>
          <circleGeometry args={[TUNING.dieSize * 0.62, 24]} />
          <meshBasicMaterial color="#000000" transparent opacity={0.28} />
        </mesh>
      ))}
      <primitive object={holder} />
    </>
  );
}

document.body.style.margin = '0';
const host = document.createElement('div');
host.style.width = `${W}px`;
host.style.height = `${H}px`;
document.body.appendChild(host);
createRoot(host).render(
  <Canvas
    style={{ width: W, height: H }}
    gl={{ antialias: true, preserveDrawingBuffer: true }}
    onCreated={({ gl }) => {
      gl.toneMapping = THREE.ACESFilmicToneMapping;
    }}
  >
    <color attach="background" args={[ARENAS[ARENA].skyColor]} />
    <Stage />
  </Canvas>,
);
