import { useFrame, useThree } from '@react-three/fiber/native';
import * as CANNON from 'cannon-es';
import * as Haptics from 'expo-haptics';
import { AppState } from 'react-native';
import React, { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { playClack, playThrow } from '../audio/sounds';
import { MOAT, ObstacleLayout } from '../game/obstacles';
import { ARENAS, ArenaId } from '../arena/arenas';
import { obstacleLook } from '../arena/obstacleLooks';
import { Mound, Pit } from '../arena/Hazards';
import { BUMP_SECONDS, bumpSquash, gulpScale } from '../arena/hazardShapes';
import { WaterClock } from '../arena/waterClock';
import { createDieBody, throwDie } from '../dice/die';
import {
  dieSpeed,
  freezeDice,
  isOutOfBounds,
  readFaces,
  shouldCallRoll,
} from '../dice/settle';
import { DieMesh } from '../dice/DieMesh';
import { createDieEffect, DieEffect, DieEffectId, DieSample } from '../dice/dieEffect';
import { PatternId } from '../dice/patterns';
import { ColorDef } from '../game/colors';
import { laneColors, PrisonerUnit } from '../game/modes';
import { Prisoners } from '../game/Prisoners';
import { RETREAT_SLOTS } from '../game/stations';
import { TUNING } from '../game/tuning';
import type { DiePose } from '../game/menuScenes';
import type { FloorPoint, TargetSpot } from '../game/targetSpot';
import { addTrayBodies, createPhysicsWorld } from '../physics/world';
import { cameraBase } from './cameraFit';
import { CameraRig } from './CameraRig';

/** A flick in world space, from the player's gesture. */
export interface Flick {
  x: number;
  z: number;
}

export interface SceneControls {
  /**
   * Throw both dice, carrying the player's flick if there was one. Reports
   * whether the throw went out, or was ignored because a roll was still in
   * progress: rolls are binding until the dice settle, and a touch during
   * one throws nothing, then or later.
   */
  throwAll: (flick?: Flick) => 'launched' | 'ignored';
}

interface DiceSceneProps {
  /** Receives the imperative throw API once the scene is mounted. */
  controlsRef: React.MutableRefObject<SceneControls | null>;
  onThrow: () => void;
  /**
   * The faces on top, and where each die came to rest on the floor (the
   * target spot reads the second: src/game/targetSpot.ts).
   */
  onSettled: (faces: ColorDef[], resting: FloorPoint[]) => void;
  /**
   * The target spot to draw, or null for none. TestFlight only for now
   * (src/game/testflight.ts); the App Store game always passes null.
   */
  targetSpot?: TargetSpot | null;
  /**
   * Where to SET the dice down, for the picture behind the home screen
   * (src/game/menuScenes.ts), or null to leave them to the physics.
   * Going back to null puts them on their start spots. Looks only: the
   * dice are asleep while posed and nothing is read off them.
   */
  pose?: DiePose[] | null;
  /** A die just went under in the moat (Hard mode). */
  onMoatSink?: () => void;
  /** The prisoner lineup with current stations (drives the figures). */
  units: PrisonerUnit[];
  /** Increment to fire a celebratory camera shake (e.g. on each rescue). */
  shakeSignal: number;
  /** This round's obstacle placements. Remount the scene when it changes. */
  layout: ObstacleLayout;
  /** Which arena theme to draw (trophy unlocks switch this). */
  arenaId: ArenaId;
  /** Equipped dice skin's shell colour and pattern (src/game/diceSkins.ts). */
  dieBodyColor: string;
  diePattern?: PatternId;
  diePatternInk?: string;
  dieSymbols?: boolean;
  /**
   * Something the equipped skin does beyond its paint — the Fire and Ice
   * dice. See src/dice/dieEffect.ts. Looks only: nothing here reaches
   * the physics or the settle rule.
   */
  dieEffect?: DieEffectId;
  /**
   * The board is otherwise asleep and only the water wants drawing — see
   * WaterClock. Passed down from the frameloop rule in DiceDemoScreen.
   */
  waterIdle?: boolean;
}

const DIE_START_POSITIONS: [number, number, number][] = [
  [-0.9, TUNING.dieSize / 2, 2.2],
  [0.9, TUNING.dieSize / 2, 2.4],
];

/**
 * The full 3D scene: physics world, castle arena, two dice, prisoners,
 * blob shadows, settle detection, collision haptics, and camera shake.
 */
export function DiceScene({
  controlsRef,
  onThrow,
  onSettled,
  onMoatSink,
  units,
  shakeSignal,
  layout,
  arenaId,
  dieBodyColor,
  diePattern = 'plain',
  diePatternInk,
  dieSymbols = false,
  dieEffect,
  waterIdle = false,
  targetSpot = null,
  pose = null,
}: DiceSceneProps) {
  const ArenaComponent = ARENAS[arenaId].Component;
  /*
    The colour of each retreat pad, handed to the scenery.

    Built from the prisoners rather than from the mode, so the pads
    cannot disagree with where the figures are actually sent — one list,
    read by the arena that paints the row and by the board that walks
    soldiers onto it. See laneColors() and David's request of 20 Sep
    2026.
  */
  const padColors = useMemo(() => laneColors(units, RETREAT_SLOTS.length), [units]);
  // How this battlefield dresses its hazards. See obstacleLooks.ts.
  const look = obstacleLook(arenaId);
  const lighting = ARENAS[arenaId].lighting;
  // The parent remounts this scene (key includes the round) whenever the
  // layout changes, so building the world once per mount is correct.
  const obstacles = layout;
  const physics = useMemo(() => {
    const p = createPhysicsWorld();
    addTrayBodies(p, obstacles);
    return p;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const diceBodies = useMemo(
    () =>
      DIE_START_POSITIONS.map((pos) => {
        const body = createDieBody(physics.dieMaterial, pos);
        physics.world.addBody(body);
        return body;
      }),
    [physics],
  );

  const dieMeshRefs = useRef<(THREE.Group | null)[]>([]);

  /*
    The home screen's arrangement of the dice. Each die is put where the
    scene says and sent to sleep, so the physics leaves it alone: a die
    tipped up on its edge against the other would fall over the moment
    it was simulated, and it is a picture, not a throw. When the pose is
    taken away the dice go back to their start spots, flat, which is
    where a Store preview and the first throw expect them.
  */
  const invalidate = useThree((state) => state.invalidate);
  const posed = useRef(false);
  useEffect(() => {
    if (pose === null && !posed.current) return;
    diceBodies.forEach((body, i) => {
      const to = pose?.[i];
      const [startX, startY, startZ] = DIE_START_POSITIONS[i];
      body.velocity.set(0, 0, 0);
      body.angularVelocity.set(0, 0, 0);
      if (to) {
        body.position.set(to.x, to.y, to.z);
        body.quaternion.set(to.quat[0], to.quat[1], to.quat[2], to.quat[3]);
      } else {
        body.position.set(startX, startY, startZ);
        body.quaternion.set(0, 0, 0, 1);
      }
      body.sleep();
      // Drawn bigger while they are the picture behind the menu: the
      // battle camera makes a die small, and nothing is thrown here.
      dieMeshRefs.current[i]?.scale.setScalar(to ? TUNING.menuScene.scale : 1);
    });
    posed.current = pose !== null;
    // The board may be drawing only on demand; ask for the frame that
    // moves the pictures of the dice to where their bodies now are.
    invalidate();
  }, [pose, diceBodies, invalidate]);

  /*
    The Fire or Ice dice's effect, built only while that skin is on the
    table (or in its Store preview), and thrown away the moment it is
    not. Read through a ref inside the throw and the frame loop, so
    swapping skins never re-creates the throw controls. The layout is
    fixed for the life of this scene (it is remounted when it changes),
    so the effect is told where the moat is once.
  */
  const fire = useMemo<DieEffect | null>(
    () =>
      dieEffect !== undefined
        ? createDieEffect(dieEffect, DIE_START_POSITIONS.length, obstacles.moat)
        : null,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [dieEffect],
  );
  useEffect(() => () => fire?.dispose(), [fire]);
  const fireRef = useRef<DieEffect | null>(fire);
  fireRef.current = fire;
  // Where each die is, handed to the fire every frame. Built once and
  // written in place: nothing in the frame loop allocates.
  const fireSamples = useMemo<DieSample[]>(
    () =>
      DIE_START_POSITIONS.map(([x, y, z]) => ({
        x, y, z, vx: 0, vy: 0, vz: 0,
        quaternion: new THREE.Quaternion(),
        moving: false,
      })),
    [],
  );
  const shadowRefs = useRef<(THREE.Mesh | null)[]>([]);

  // Settle tracking (mutable, not state — updated every frame).
  const stillFrames = useRef(0);
  const awaitingSettle = useRef(false);
  const throwStartedAt = useRef(0);

  // Moat sinking: timestamp until which each die stays underwater before
  // being fished out; 0 = not sinking. Splash ring animation progress.
  const sinkUntil = useRef<number[]>([0, 0]);
  /**
   * A die can be swallowed by the moat at most once per roll. Without this
   * the same die can be knocked back in again and again, and each capture
   * restarts the settle clock — a roll that drags on for many seconds and
   * is tedious rather than dramatic.
   */
  const sankThisRoll = useRef<boolean[]>([false, false]);
  const splashRef = useRef<THREE.Mesh | null>(null);
  const splashT = useRef(1); // >= 1 means idle
  /*
    The traps answer back (docs/board-redesign.md, "haptics and
    micro-animation"): the pit gives a quick gulp when it swallows a die,
    timed off the splash above, and the bump squashes a little when a die
    glances off it. Looks only — the physics bodies never move.
  */
  const pitSpringRef = useRef<THREE.Group | null>(null);
  const moundSpringRef = useRef<THREE.Group | null>(null);
  const moundT = useRef(BUMP_SECONDS); // >= BUMP_SECONDS means idle

  // Camera shake amount, decays every frame.
  const shake = useRef(0);
  const lastShakeSignal = useRef(shakeSignal);
  useEffect(() => {
    if (shakeSignal !== lastShakeSignal.current) {
      lastShakeSignal.current = shakeSignal;
      shake.current = 1;
    }
  }, [shakeSignal]);

  /*
    Coming back from the background does not decide the roll.

    The 3200 ms backstop in src/dice/settle.ts is the one settle path
    with no motion, sleep or grounded test — it fires purely on elapsed
    time, and elapsed is wall-clock while the render loop stops the
    moment the app goes away. So backgrounding mid-roll for four seconds
    used to mean the very first resumed frame hit the backstop, teleported
    a still-airborne die to the floor on whatever face happened to be
    nearest up, and counted it.

    Restarting the clock on return is the same fix the moat respawn
    already uses further down: measuring from the original throw charges
    the roll for time it did not spend rolling.
  */
  useEffect(() => {
    const sub = AppState.addEventListener('change', (next) => {
      if (next === 'active' && awaitingSettle.current) {
        throwStartedAt.current = Date.now();
      }
    });
    return () => sub.remove();
  }, []);

  // Collision haptics: light tick on hard impacts, throttled.
  useEffect(() => {
    const lastTick = { t: 0 };
    const onCollide = (event: { body: CANNON.Body; contact: CANNON.ContactEquation }) => {
      const impact = event.contact.getImpactVelocityAlongNormal();
      const now = Date.now();
      if (
        impact > TUNING.haptics.collisionMinImpact &&
        now - lastTick.t > TUNING.haptics.collisionCooldownMs
      ) {
        lastTick.t = now;
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
        playClack();
      } else if (
        // A die glancing off the bump: a softer tap than a hard hit, and
        // the bump's own squash. Shares the cooldown, so a die rolling
        // over the top does not buzz.
        event.body.material?.name === 'mound' &&
        impact > TUNING.haptics.moundMinImpact &&
        now - lastTick.t > TUNING.haptics.collisionCooldownMs
      ) {
        lastTick.t = now;
        moundT.current = 0;
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Soft).catch(() => {});
      }
    };
    diceBodies.forEach((body) => body.addEventListener('collide', onCollide));
    return () => {
      diceBodies.forEach((body) => body.removeEventListener('collide', onCollide));
    };
  }, [diceBodies]);

  useEffect(() => {
    const launch = (flick?: Flick) => {
      awaitingSettle.current = true;
      stillFrames.current = 0;
      throwStartedAt.current = Date.now();
      sankThisRoll.current = [false, false];
      diceBodies.forEach((body) => throwDie(body, { flick }));
      fireRef.current?.thrown(fireSamples);
      playThrow();
      onThrow();
    };

    controlsRef.current = {
      throwAll: (flick) => {
        // Every roll is binding: no re-throwing while dice are still
        // tumbling, or players could cancel bad rolls mid-air (which
        // guts Ultimate's prisoner-exchange rule entirely).
        //
        // A touch that lands mid-roll is IGNORED, not remembered. It used
        // to be queued and thrown by itself the moment the dice settled,
        // so a second, barely-there brush of the screen during the tumble
        // rolled the dice again with nobody meaning it. Marc, 5 Nov 2026:
        // "If someone swipes twice too fast and doesn't even really touch
        // it the second time it automatically rolls the second time but
        // it shouldn't." Nothing tells the settle rule anything either —
        // that reach-back is what let a player spam the board clear.
        if (awaitingSettle.current) return 'ignored';
        launch(flick);
        return 'launched';
      },
    };
    return () => {
      controlsRef.current = null;
    };
  }, [controlsRef, diceBodies, fireSamples, onThrow]);

  useFrame((state, delta) => {
    physics.world.step(
      TUNING.physics.timeStep,
      Math.min(delta, 0.05),
      TUNING.physics.maxSubSteps,
    );

    let stillNow = true;
    diceBodies.forEach((body, i) => {
      const mesh = dieMeshRefs.current[i];
      /*
        Frozen into the pond (the Ice dice): the PICTURE stays where it
        was caught, stuck half out of the ice, while the body sinks and
        is fished out on the usual clock. Only the mesh is held.
      */
      const held = sinkUntil.current[i] > 0 ? fireRef.current?.heldAt(i) ?? null : null;
      if (mesh && held !== null) {
        mesh.position.y = held;
      } else if (mesh) {
        mesh.position.set(body.position.x, body.position.y, body.position.z);
        mesh.quaternion.set(
          body.quaternion.x,
          body.quaternion.y,
          body.quaternion.z,
          body.quaternion.w,
        );
      }

      // Cheap blob shadow: follows the die, shrinks/fades with height.
      const shadow = shadowRefs.current[i];
      if (shadow) {
        shadow.position.set(body.position.x, 0.02, body.position.z);
        const height = Math.max(body.position.y - TUNING.dieSize / 2, 0);
        const scale = Math.max(1 - height * 0.12, 0.45);
        shadow.scale.setScalar(posed.current ? scale * TUNING.menuScene.scale : scale);
        const material = shadow.material as THREE.MeshBasicMaterial;
        material.opacity = 0.28 * Math.max(1 - height * 0.18, 0.25);
      }

      // Moat sinking: when a die dips under the surface it is marked as
      // sinking and left to fall VISIBLY through the translucent water for
      // ~0.9s before being fished back out — so the player sees it drown.
      const now = Date.now();
      const inMoatZone =
        obstacles.moat !== null &&
        Math.abs(body.position.x - obstacles.moat.x) < MOAT.size / 2 + 0.15 &&
        Math.abs(body.position.z - obstacles.moat.z) < MOAT.size / 2 + 0.15;
      const sinking = sinkUntil.current[i] > 0;
      if (!sinking && !sankThisRoll.current[i] && inMoatZone && body.position.y < 0.12) {
        sinkUntil.current[i] = now + 900;
        splashT.current = 0; // kick off the splash ring
        fireRef.current?.sank(i, body.position.x, body.position.z);
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy).catch(() => {});
        onMoatSink?.();
      }
      const respawn = () => {
        /*
          Back on its own start spot, unless the other die is lying on
          it. Then it was put down INSIDE that die, and the two were
          thrown apart at full speed: about one fished-out die in ten,
          and it looked like the dice exploding for no reason. It takes
          whichever start spot is furthest from the other dice instead.
        */
        const clearOf = ([x, , z]: [number, number, number]) =>
          Math.min(
            ...diceBodies
              .filter((other) => other !== body)
              .map((other) => Math.hypot(other.position.x - x, other.position.z - z)),
            Infinity,
          );
        const own = DIE_START_POSITIONS[i];
        const [startX, startY, startZ] =
          clearOf(own) >= TUNING.dieSize * 1.5
            ? own
            : DIE_START_POSITIONS.reduce((best, spot) => (clearOf(spot) > clearOf(best) ? spot : best), own);
        // Placed back on the board rather than dropped: a die fished out
        // of the moat has already cost the player the sinking animation, so
        // it settles almost at once instead of bouncing around again.
        body.position.set(startX, startY + 0.15, startZ);
        body.velocity.set(0, 0, 0);
        body.angularVelocity.set(0, 0, 0);
        body.wakeUp();
        sinkUntil.current[i] = 0;
        sankThisRoll.current[i] = true;
        // A die fished out of the moat is dropped back in and rolls again,
        // so the settle deadline restarts here. Measuring from the original
        // throw charged it for the time it spent underwater and left it
        // being snapped still mid-bounce when the backstop fired.
        throwStartedAt.current = Date.now();
      };
      if (sinking) {
        // Slow the fall so the die lingers visibly under the water.
        body.velocity.y = Math.max(body.velocity.y, -1.6);
        if (now >= sinkUntil.current[i] || body.position.y < -3) {
          fireRef.current?.fishedOut(i);
          respawn();
        }
      } else if (isOutOfBounds(body)) {
        respawn();
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy).catch(() => {});
      }

      if (dieSpeed(body) > TUNING.settle.speedThreshold) stillNow = false;
    });

    if (fire) {
      diceBodies.forEach((body, i) => {
        const sample = fireSamples[i];
        sample.x = body.position.x;
        sample.y = body.position.y;
        sample.z = body.position.z;
        sample.vx = body.velocity.x;
        sample.vy = body.velocity.y;
        sample.vz = body.velocity.z;
        sample.quaternion.set(
          body.quaternion.x,
          body.quaternion.y,
          body.quaternion.z,
          body.quaternion.w,
        );
        sample.moving = dieSpeed(body) > TUNING.settle.speedThreshold;
      });
      // A sprite's size in world units, turned into pixels at one unit
      // from the camera.
      const camera = state.camera as THREE.PerspectiveCamera;
      const pointScale =
        (state.size.height * state.viewport.dpr) /
        (2 * Math.tan(((camera.fov ?? 45) * Math.PI) / 360));
      fire.update(Math.min(delta, 0.05), state.clock.elapsedTime, fireSamples, pointScale);
    }

    // Splash ring animation over the moat.
    if (splashRef.current && splashT.current < 1) {
      splashT.current = Math.min(splashT.current + delta / 0.7, 1);
      const t = splashT.current;
      splashRef.current.visible = true;
      splashRef.current.scale.setScalar(0.4 + t * 1.5);
      (splashRef.current.material as THREE.MeshBasicMaterial).opacity =
        0.85 * (1 - t);
    } else if (splashRef.current) {
      splashRef.current.visible = false;
    }

    // The trap springs. Written in place every frame: nothing allocates.
    if (pitSpringRef.current) {
      const s = gulpScale(splashT.current * 0.7);
      pitSpringRef.current.scale.set(s, 1, s);
    }
    if (moundSpringRef.current) {
      if (moundT.current < BUMP_SECONDS) moundT.current += delta;
      const sy = bumpSquash(moundT.current);
      const sxz = 1 + (1 - sy) * 0.5;
      moundSpringRef.current.scale.set(sxz, sy, sxz);
    }

    // Camera shake with decay, offset from the auto-fitted base position.
    if (shake.current > 0.01) {
      state.camera.position.set(
        cameraBase.x + (Math.random() - 0.5) * 0.18 * shake.current,
        cameraBase.y + (Math.random() - 0.5) * 0.12 * shake.current,
        cameraBase.z + (Math.random() - 0.5) * 0.18 * shake.current,
      );
      shake.current *= 0.88;
    } else if (shake.current !== 0) {
      shake.current = 0;
      state.camera.position.copy(cameraBase);
    }

    if (awaitingSettle.current) {
      // The settle rule itself lives in src/dice/settle.ts so the headless
      // test suite can exercise exactly this logic (see tests/physics).
      const elapsed = Date.now() - throwStartedAt.current;
      stillFrames.current = stillNow ? stillFrames.current + 1 : 0;

      if (shouldCallRoll(diceBodies, elapsed, stillFrames.current)) {
        awaitingSettle.current = false;
        /*
          THE DIE IS LEFT EXACTLY WHERE IT LANDED.

          There used to be a righting step here. A die that came to rest
          cocked — perched on an obstacle, or leaning on a wall — was
          turned square and dropped flat before the result was shown, on
          the reasoning that the player should see the colour the game
          counted rather than a die at an angle.

          David, 10 Sep 2026: "when a dice lands too close to the wall
          and doesn't land flat, it teleports down to be flat, but don't
          make it do that, just make it count whatever's on top like what
          it used to do." Watching a die you have just thrown jump to a
          new position is worse than reading it at an angle — it looks
          like the game moved your dice, because it did.

          NOTHING ABOUT THE RESULT CHANGES. That was true of the righting
          step too, and it is the reason removing it is safe:
          `topFaceColor` reports the nearest-up face, which is the same
          face the snap used to turn upward. The colour counted is the
          colour on top, before and after — the only difference is that
          the die is no longer moved to make it obvious.

          What it costs: a die wedged at an angle can have two faces
          nearly equally up, and then the one the game counts is not
          obviously the one on top. That is the trade David asked for,
          knowingly, and it is one line to put back.

          `snapDieToNearestFace` is kept, and still tested, for exactly
          that reason.
        */
        freezeDice(diceBodies);
        onSettled(
          readFaces(diceBodies),
          // Left to right, the order readFaces gives the colours in. They
          // used to go out in body order, so when the dice had crossed,
          // the target spot credited the wrong die (10 Dec 2026).
          [...diceBodies]
            .sort((a, b) => a.position.x - b.position.x)
            .map((b) => ({ x: b.position.x, z: b.position.z })),
        );
        // Nothing is thrown for a touch that arrived mid-roll: the next
        // roll is the next deliberate touch (throwAll above).
      }
    }
  });

  return (
    <>
      <CameraRig menu={pose !== null} />
      <WaterClock idle={waterIdle} />
      {/*
        Lighting belongs to the ARENA, not to the scene. It used to be
        these three fixed lights for every arena, which is why Sunset
        Castle looked like the day castle repainted: a high white sun was
        still overhead. Because the lights are global they also fall on
        the dice and the prisoners, so the hour changes for everything on
        the table rather than for the scenery alone.
      */}
      <hemisphereLight
        args={[
          lighting.hemisphere.sky,
          lighting.hemisphere.ground,
          lighting.hemisphere.intensity,
        ]}
      />
      <directionalLight
        position={lighting.key.position}
        intensity={lighting.key.intensity}
        color={lighting.key.color}
      />
      <directionalLight
        position={lighting.fill.position}
        intensity={lighting.fill.intensity}
        color={lighting.fill.color}
      />

      <ArenaComponent padColors={padColors} />
      <Prisoners units={units} symbols={dieSymbols} />

      {/*
        Difficulty obstacles, dressed for the battlefield they are on.
        The physics is identical everywhere — same sphere, same hole — so
        Hard is Hard whichever arena you pick. Only the look changes.
      */}
      {obstacles.mound && (
        <Mound
          look={look}
          position={[obstacles.mound.x, 0, obstacles.mound.z]}
          springRef={moundSpringRef}
        />
      )}
      {obstacles.moat && (
        <group position={[obstacles.moat.x, 0, obstacles.moat.z]}>
          {/*
            Each board's own pit: water, lava, a hatch onto the stars
            (src/arena/Hazards.tsx). Always the same square hole beneath.
          */}
          <Pit look={look} springRef={pitSpringRef} />
          {/* Splash ring (animated on sink) */}
          <mesh
            ref={(m) => {
              splashRef.current = m;
            }}
            visible={false}
            position={[0, 0.06, 0]}
            rotation={[-Math.PI / 2, 0, 0]}
          >
            <ringGeometry args={[0.42, 0.55, 24]} />
            <meshBasicMaterial color="#ffffff" transparent opacity={0} />
          </mesh>
        </group>
      )}

      {targetSpot && <TargetRing spot={targetSpot} />}

      {/* Dice */}
      {DIE_START_POSITIONS.map((_pos, i) => (
        <DieMesh
          key={`die-${i}`}
          bodyColor={dieBodyColor}
            pattern={diePattern}
            patternInk={diePatternInk}
            symbols={dieSymbols}
          ref={(mesh: THREE.Group | null) => {
            dieMeshRefs.current[i] = mesh;
          }}
        />
      ))}

      {fire && <primitive object={fire.group} />}

      {/* Blob shadows */}
      {DIE_START_POSITIONS.map((_pos, i) => (
        <mesh
          key={`shadow-${i}`}
          ref={(mesh) => {
            shadowRefs.current[i] = mesh;
          }}
          rotation={[-Math.PI / 2, 0, 0]}
          position={[0, 0.02, 0]}
        >
          <circleGeometry args={[TUNING.dieSize * 0.62, 24]} />
          <meshBasicMaterial color="#000000" transparent opacity={0.28} />
        </mesh>
      ))}
    </>
  );
}

/**
 * The target spot on the floor: a bright ring and a faint fill that
 * breathe, so it reads on every battlefield without hiding the floor.
 * Looks only; whether a die is in it is decided in targetSpot.ts.
 */
function TargetRing({ spot }: { spot: TargetSpot }) {
  const ring = useRef<THREE.MeshBasicMaterial>(null);
  const fill = useRef<THREE.MeshBasicMaterial>(null);
  useFrame(({ clock }) => {
    const t = (clock.getElapsedTime() / TUNING.targetSpot.pulseSeconds) * Math.PI * 2;
    const pulse = 0.5 + 0.5 * Math.sin(t);
    if (ring.current) ring.current.opacity = 0.7 + 0.3 * pulse;
    if (fill.current) fill.current.opacity = 0.12 + 0.12 * pulse;
  });
  return (
    <group position={[spot.x, 0.025, spot.z]} rotation={[-Math.PI / 2, 0, 0]}>
      <mesh>
        <circleGeometry args={[spot.radius, 40]} />
        <meshBasicMaterial ref={fill} color="#fff3a8" transparent opacity={0.18} depthWrite={false} />
      </mesh>
      <mesh position={[0, 0, 0.002]}>
        <ringGeometry args={[spot.radius * 0.86, spot.radius, 48]} />
        <meshBasicMaterial ref={ring} color="#ffd23f" transparent opacity={0.9} depthWrite={false} />
      </mesh>
      <mesh position={[0, 0, 0.002]}>
        <ringGeometry args={[spot.radius * 0.36, spot.radius * 0.46, 32]} />
        <meshBasicMaterial color="#ffd23f" transparent opacity={0.75} depthWrite={false} />
      </mesh>
    </group>
  );
}
