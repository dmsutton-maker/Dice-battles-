import React, { useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { fuse, useBuilt } from './fairKit';
import {
  bedParts, boomParts, bucketParts, Fused, houseParts, loadParts, paddleArmParts, scoopParts, SiteYard, stickParts, tracksParts, truckParts, workerParts,
} from './constructionsiteBoard';
import {
  beaconAt, BED_LIFT, bedAt, DIGGER, diggerAt, FLAGGER, flaggerAt, GROUND, loadAt, roadAt, TRUCK, truckAt, WORKER,
} from './constructionsitePlace';
import { useSceneryTick } from './sceneryClock';

/**
 * The Construction Site's life (coin shop, built 14 Dec 2026): one dump
 * truck going round the haul road for ever, and the excavator and the
 * worker it goes past.
 *
 * The truck pulls up beside the excavator on the left and is given two
 * buckets of earth, one at a time. It drives off down the left-hand
 * side toward the player, across in front of the near wall and away up
 * the right-hand side, all at one speed, to the tipping grate; there it
 * stops with its tail over the grate, lifts its bed, and the earth runs
 * out and down between the bars. It lets its bed down and drives on
 * round the far end, behind the site office, to the excavator again.
 * While the truck is away the excavator goes on working: it moves earth
 * from the heap in front of it to the heap behind, a bucket at a time.
 * The worker by the road holds a paddle up, red-brown side showing, as
 * the truck comes, turns it to green and waves it on. A lamp on the
 * truck's cab breathes. (The crane, the mixer and the lamp by the grate
 * are constructionsiteBoard.tsx's, on the same clock.)
 *
 * All of it on a timer: scenery is told nothing about the game.
 *
 * Built to be read from above: the truck is a coral cab and a slate
 * bed with or without earth in it; the excavator is a teal house on two
 * tracks with a long arm; the worker is an ochre hat, rust shoulders
 * and a round paddle. Moved on a scenery tick that allocates nothing
 * (sceneryClock.ts); constructionsitePlace.ts says where and when.
 */

const RD: [number, number] = [0, 0];

/** The dump truck. */
function DumpTruck() {
  const root = useRef<THREE.Group | null>(null);
  const bed = useRef<THREE.Group | null>(null);
  const load = useRef<THREE.Group | null>(null);
  const lamp = useRef<THREE.MeshBasicMaterial | null>(null);
  const bodyGeo = useBuilt(() => fuse(truckParts()));
  const bedGeo = useBuilt(() => fuse(bedParts()));
  const loadGeo = useBuilt(() => fuse(loadParts()));
  const tick = useMemo(
    () => (t: number) => {
      const heading = roadAt(truckAt(t), RD);
      if (root.current) {
        root.current.position.set(RD[0], GROUND, RD[1]);
        root.current.rotation.y = heading;
      }
      const lift = bedAt(t);
      if (bed.current) bed.current.rotation.x = -lift * BED_LIFT;
      const full = loadAt(t);
      if (load.current) {
        const k = Math.max(full, 0.0001);
        load.current.visible = full > 0.02;
        if (lift > 0) {
          // As the bed goes up the earth slides to the tail and runs out of it: it gets lower and shorter, toward the tail.
          load.current.scale.set(1, 0.35 + 0.65 * k, 0.25 + 0.75 * k);
          load.current.position.z = TRUCK.bed / 2 - (1 - k) * TRUCK.bed * 0.36;
        } else {
          // Being loaded: the heap grows where the buckets land.
          load.current.scale.set(0.55 + 0.45 * k, 0.3 + 0.7 * k, 0.55 + 0.45 * k);
          load.current.position.z = TRUCK.bed / 2;
        }
      }
      const b = beaconAt(t, 1.3);
      if (lamp.current) lamp.current.color.setRGB(0.62 + 0.38 * b, 0.4 + 0.3 * b, 0.12 + 0.1 * b);
    },
    [],
  );
  useSceneryTick(tick);
  useLayoutEffect(() => tick(0), [tick]);
  const cabZ = TRUCK.long / 2 - (TRUCK.long - TRUCK.bed - 0.05) / 2;
  return (
    <group ref={root}>
      <Fused geo={bodyGeo} rough={0.55} />
      <mesh position={[0, TRUCK.cab + 0.012, cabZ - 0.02]}>
        <sphereGeometry args={[0.03, 7, 4, 0, Math.PI * 2, 0, Math.PI / 2]} />
        <meshBasicMaterial ref={lamp} color="#e0a040" toneMapped={false} />
      </mesh>
      <group ref={bed} position={[0, TRUCK.floor, -TRUCK.long / 2 + 0.01]}>
        <Fused geo={bedGeo} rough={0.6} />
        <group ref={load} position={[0, 0.02, TRUCK.bed / 2]}>
          <Fused geo={loadGeo} rough={1} />
        </group>
      </group>
    </group>
  );
}

const D: [number, number, number, number, number] = [0, 0, 0, 0, 0];

/** The excavator. */
function Excavator() {
  const house = useRef<THREE.Group | null>(null);
  const boom = useRef<THREE.Group | null>(null);
  const stick = useRef<THREE.Group | null>(null);
  const bucket = useRef<THREE.Group | null>(null);
  const scoop = useRef<THREE.Group | null>(null);
  const tracksGeo = useBuilt(() => fuse(tracksParts()));
  const houseGeo = useBuilt(() => fuse(houseParts()));
  const boomGeo = useBuilt(() => fuse(boomParts()));
  const stickGeo = useBuilt(() => fuse(stickParts()));
  const bucketGeo = useBuilt(() => fuse(bucketParts()));
  const scoopGeo = useBuilt(() => fuse(scoopParts()));
  const tick = useMemo(
    () => (t: number) => {
      diggerAt(t, D);
      if (house.current) house.current.rotation.y = D[0];
      if (boom.current) boom.current.rotation.x = -D[1];
      if (stick.current) stick.current.rotation.x = D[2];
      // The bucket's own turn is measured against the ground, so that curled it carries level whatever the arm is doing.
      if (bucket.current) bucket.current.rotation.x = D[1] - D[2] + (1.45 - D[3]);
      if (scoop.current) {
        scoop.current.visible = D[4] > 0.03;
        scoop.current.scale.setScalar(Math.max(D[4], 0.0001));
      }
    },
    [],
  );
  useSceneryTick(tick);
  useLayoutEffect(() => tick(0), [tick]);
  return (
    <group position={[DIGGER.x, GROUND, DIGGER.z]} scale={DIGGER.scale}>
      <Fused geo={tracksGeo} rough={0.8} />
      <group ref={house}>
        <Fused geo={houseGeo} rough={0.5} />
        <group ref={boom} position={[0.07, DIGGER.hingeY, DIGGER.hingeZ]}>
          <Fused geo={boomGeo} rough={0.5} />
          <group ref={stick} position={[0, 0, DIGGER.boom]}>
            <Fused geo={stickGeo} rough={0.5} />
            <group ref={bucket} position={[0, 0, DIGGER.stick]}>
              <Fused geo={bucketGeo} rough={0.5} />
              <group ref={scoop}>
                <Fused geo={scoopGeo} rough={1} />
              </group>
            </group>
          </group>
        </group>
      </group>
    </group>
  );
}

const F: [number, number, number] = [0, 0, 0];
/** How far up the paddle arm goes, in radians from hanging down: up and a little forward, so that the camera overhead sees the paddle's face. */
export const PADDLE_UP = 2.2;

/** The worker with the paddle. */
function Flagger() {
  const arm = useRef<THREE.Group | null>(null);
  const twist = useRef<THREE.Group | null>(null);
  const bodyGeo = useBuilt(() => fuse(workerParts()));
  const armGeo = useBuilt(() => fuse(paddleArmParts()));
  const tick = useMemo(
    () => (t: number) => {
      flaggerAt(t, F);
      if (arm.current) arm.current.rotation.set(-PADDLE_UP * (0.25 + 0.75 * F[0]), 0, F[1]);
      if (twist.current) twist.current.rotation.y = F[2] * Math.PI;
    },
    [],
  );
  useSceneryTick(tick);
  useLayoutEffect(() => tick(0), [tick]);
  return (
    <group position={[FLAGGER.x, GROUND, FLAGGER.z]} scale={FLAGGER.scale}>
      <Fused geo={bodyGeo} rough={0.85} />
      <group ref={arm} position={[WORKER.shoulderX, WORKER.shoulderY, 0]}>
        <group ref={twist}>
          <Fused geo={armGeo} rough={0.8} />
        </group>
      </group>
    </group>
  );
}

export function ConstructionsiteLife() {
  return (
    <group>
      <SiteYard />
      <DumpTruck />
      <Excavator />
      <Flagger />
    </group>
  );
}
