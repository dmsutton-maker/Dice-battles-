import React, { useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { fuse, useBuilt } from './fairKit';
import {
  bedParts, boomParts, bucketParts, EARTH, Fused, HEAP_HUE, heapParts, houseParts, loadParts, paddleArmParts, scoopParts, SiteYard, stickParts, tracksParts,
  truckParts, workerParts,
} from './constructionsiteBoard';
import {
  beaconAt, BED_LIFT, bedAt, clodAt, CLODS, DIGGER, diggerAt, FLAGGER, flaggerAt, GROUND, HEAP_FROM, HEAP_TO, heapAt, heapSize, loadAt, roadAt, TRUCK, truckAt,
  WORKER,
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
 * The truck's buckets are dug out of the trench at the excavator's
 * feet. While the truck is away the excavator goes on working: it
 * moves five buckets from the heap in front of it to the heap behind,
 * and then the same five back, and each heap is as big as what is on
 * it: it sinks and narrows as the bucket bites, and grows as the
 * bucket is poured on it, a little dirt falling as it is.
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
        <group ref={boom} position={[DIGGER.armX, DIGGER.hingeY, DIGGER.hingeZ]}>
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

/* ── the two heaps ────────────────────────────────────────────────── */

const HM = new THREE.Matrix4();
const HQ = new THREE.Quaternion();
const HV = new THREE.Vector3();
const HS = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);
const HEAP_NOW: [number, number] = [0, 0];
const HEAP_BIG: [number, number] = [0, 0];
const CLOD: [number, number, number, number] = [0, 0, 0, 0];
/** How far round each heap is turned, so that the two are not the one heap twice, and how much lower the far one is built. */
export const HEAP_TURNS: readonly number[] = [0, 2.2];
/** What the near heap is tinted, from the paler earth the far one is: the site's own darker earth. */
export const HEAP_TINTS: readonly string[] = (() => {
  const pale = new THREE.Color(HEAP_HUE);
  const dark = new THREE.Color(EARTH);
  return ['#' + new THREE.Color(Math.min(1, dark.r / pale.r), Math.min(1, dark.g / pale.g), Math.min(1, dark.b / pale.b)).getHexString(), '#ffffff'];
})();
/** One heap at its full size, on the origin: both heaps, and every clod that falls from the bucket, are this one piece, drawn in one call. */
export function heapGeometry(): THREE.BufferGeometry {
  return fuse(heapParts(HEAP_FROM.r, HEAP_FROM.high, 3, HEAP_HUE));
}
export const HEAP_PIECES = 2 + CLODS.count;

/**
 * The excavator's two heaps, and the dirt that falls from its bucket.
 * Each heap is drawn as wide and as high as the earth on it just then
 * (constructionsitePlace.ts's heapAt and heapSize): narrower and lower
 * as the bucket bites into it, bigger as the bucket is poured on it.
 */
function Heaps() {
  const ref = useRef<THREE.InstancedMesh | null>(null);
  const geo = useBuilt(() => heapGeometry());
  const tick = useMemo(
    () => (t: number) => {
      const mesh = ref.current;
      if (!mesh) return;
      heapAt(t, HEAP_NOW);
      for (let i = 0; i < 2; i++) {
        heapSize(HEAP_NOW[i], HEAP_BIG);
        const heap = i ? HEAP_TO : HEAP_FROM;
        HV.set(DIGGER.x, GROUND, heap.z);
        HQ.setFromAxisAngle(UP, HEAP_TURNS[i]);
        HS.set((HEAP_BIG[0] * heap.r) / HEAP_FROM.r, (HEAP_BIG[1] * heap.high) / HEAP_FROM.high, (HEAP_BIG[0] * heap.r) / HEAP_FROM.r);
        mesh.setMatrixAt(i, HM.compose(HV, HQ, HS));
      }
      // The dirt: the same piece, very small, and as round as it is wide.
      for (let j = 0; j < CLODS.count; j++) {
        clodAt(t, j, CLOD);
        const size = Math.max(CLOD[3], 0.0001) * CLODS.size;
        HV.set(CLOD[0], GROUND + CLOD[1], CLOD[2]);
        HQ.setFromAxisAngle(UP, j * 1.9);
        HS.set(size / HEAP_FROM.r, size / HEAP_FROM.high, size / HEAP_FROM.r);
        mesh.setMatrixAt(2 + j, HM.compose(HV, HQ, HS));
      }
      mesh.instanceMatrix.needsUpdate = true;
    },
    [],
  );
  useSceneryTick(tick);
  useLayoutEffect(() => {
    const mesh = ref.current;
    if (mesh) {
      const hue = new THREE.Color();
      for (let i = 0; i < HEAP_PIECES; i++) mesh.setColorAt(i, hue.set(HEAP_TINTS[i === 1 ? 1 : 0]));
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
    tick(0);
  }, [tick]);
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, HEAP_PIECES]} geometry={geo} frustumCulled={false}>
      <meshStandardMaterial vertexColors roughness={0.95} side={THREE.DoubleSide} />
    </instancedMesh>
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
      <Heaps />
      <DumpTruck />
      <Excavator />
      <Flagger />
    </group>
  );
}
