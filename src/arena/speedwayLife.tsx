import React, { useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { ball, box, cyl, fuse, rod, useBuilt, type Part } from './fairKit';
import { useSceneryTick } from './sceneryClock';
import { chequer, CORAL, NAVY, WHITE } from './speedwayBoard';
import { CAR_SCALE, CARS, flagYaw, MARSHAL, MARSHAL_SCALE, RACE, raceAt, SHOW, showNow, waveAt } from './speedwayPlace';

/**
 * The Speedway's life (coin shop, built 14 Dec 2026; the race, 15 Dec
 * 2026): four little race cars and the marshal.
 *
 * The cars RACE (speedwayPlace.ts, RACE): they stand in the grid boxes
 * on the front straight for the first fifteen seconds of a round, go
 * when the lamps on the gantry turn green, race ten laps in a minute
 * and a half, passing one another side by side on the long straights,
 * and the one drawn to win takes the chequered flag at the line. Then
 * they slow, roll round once more and draw up on the grid in the order
 * they finished. Each is painted its own colour: navy, teal, butter
 * and periwinkle, with a stripe over the top and a helmet in the
 * cockpit; no numbers. Behind the pit garage they are out of sight for
 * a moment. They never touch.
 *
 * The show is timed from the start of the round (roundClock.ts) and is
 * the same on both phones in a battle; on the home screen and in a
 * preview, where there is no round, it runs on the scenery clock and
 * comes round again.
 *
 * The marshal stands on a stand on the near wall at the line, in white
 * overalls and a coral cap, the chequered flag kept along the top of
 * the wall; as the winner comes to the line he brings it out over the
 * line and waves it. The flag is over the wall or the track and never
 * over the tray.
 *
 * Built to be read from above: a car is a long rounded body between
 * four fat wheels with a wing at each end; the marshal is a cap, two
 * shoulders and a flag. Each car is one draw call and the marshal two.
 * Moved on a scenery tick that allocates nothing (sceneryClock.ts).
 */

/** The ground outside the tray lies a little below the tray's own zero (ThemedArena.tsx). */
const GROUND = -0.12;

const P = new THREE.Vector3();

function Fused({ geo, rough = 0.5 }: { geo: THREE.BufferGeometry; rough?: number }) {
  return (
    <mesh geometry={geo}>
      <meshStandardMaterial vertexColors roughness={rough} side={THREE.DoubleSide} />
    </mesh>
  );
}

/* ── the cars ─────────────────────────────────────────────────────── */

/**
 * A toy race car standing on the origin, its nose toward +z: 0.84 long
 * and 0.36 wide over the wheels as it is built here, and brought down
 * to CAR_SCALE of that when it is put on the track (speedwayPlace.ts,
 * CAR), so that two fit side by side.
 *
 * It is drawn small on a phone, so it is built bold instead of fine: a
 * fat body that fills the whole of that width between the axles, four
 * big black wheels at the corners, a pointed nose with a wing across
 * the very front, a tall wing across the back, one broad stripe from
 * nose to tail and a big round helmet. From overhead: an arrow of
 * colour between four black blocks, a dot on it.
 */
export function carParts(body: string, trim: string, helmet: string): Part[] {
  const parts: Part[] = [];
  const WHEEL = 0.088;
  const TREAD = 0.104;
  const AX = 0.13;
  const FRONT = 0.215;
  const BACK = -0.235;
  // Four fat wheels, a hub cap on the outside of each.
  for (const sx of [-1, 1]) {
    for (const z of [FRONT, BACK]) {
      parts.push({ g: cyl(WHEEL, WHEEL, TREAD, 14), p: [sx * AX, WHEEL, z], r: [0, 0, Math.PI / 2], c: '#23272f' });
      parts.push({ g: cyl(0.04, 0.04, TREAD + 0.002, 10), p: [sx * AX, WHEEL, z], r: [0, 0, Math.PI / 2], c: trim });
    }
  }
  // The body: a long hull, a fat middle as wide as the car between the wheels, and a pointed nose.
  parts.push({ g: ball(0.5, 16, 10), p: [0, 0.135, -0.04], s: [0.22, 0.2, 0.7], c: body });
  parts.push({ g: ball(0.5, 16, 10), p: [0, 0.115, -0.01], s: [0.35, 0.17, 0.34], c: body });
  parts.push({ g: ball(0.5, 14, 8), p: [0, 0.11, 0.23], s: [0.15, 0.14, 0.38], c: body });
  // One broad stripe over the top of it, nose to tail.
  // (Each a clear finger proud of the hull under it, so the two never fight for the same pixels.)
  parts.push({ g: ball(0.5, 12, 10), p: [0, 0.137, -0.04], s: [0.085, 0.222, 0.704], c: trim });
  parts.push({ g: ball(0.5, 10, 8), p: [0, 0.112, 0.23], s: [0.07, 0.158, 0.384], c: trim });
  // The front wing, right across the nose, and its end plates.
  parts.push({ g: box(0.36, 0.028, 0.085), p: [0, 0.06, 0.375], c: trim });
  for (const s of [-1, 1]) parts.push({ g: box(0.03, 0.07, 0.09), p: [s * 0.167, 0.07, 0.375], c: body });
  // The rear wing: a slab across the back, up on two struts, an end plate each side.
  parts.push({ g: box(0.36, 0.03, 0.14), p: [0, 0.262, -0.348], c: trim });
  for (const s of [-1, 1]) {
    parts.push({ g: box(0.024, 0.14, 0.07), p: [s * 0.07, 0.19, -0.335], c: body });
    parts.push({ g: box(0.03, 0.085, 0.142), p: [s * 0.167, 0.25, -0.348], c: body });
  }
  // The cockpit, and the driver's helmet looking out of it, a dark visor across the front.
  parts.push({ g: ball(0.5, 12, 8), p: [0, 0.2, -0.05], s: [0.17, 0.08, 0.24], c: '#262a34' });
  parts.push({ g: ball(0.066, 12, 9), p: [0, 0.236, -0.075], c: helmet });
  parts.push({ g: box(0.09, 0.026, 0.03), p: [0, 0.244, -0.02], c: '#1e222a' });
  return parts;
}

/** The four cars' geometry is built at the toy's first size and brought down to CAR_SCALE here. */
function CarBody({ index, hold }: { index: number; hold: (g: THREE.Group | null) => void }) {
  const { body, trim, helmet } = CARS[index];
  const geo = useBuilt(() => {
    const g = fuse(carParts(body, trim, helmet));
    g.scale(CAR_SCALE, CAR_SCALE, CAR_SCALE);
    return g;
  }, [body, trim, helmet]);
  return (
    <group ref={hold}>
      <Fused geo={geo} rough={0.4} />
    </group>
  );
}

/**
 * The four cars, moved by one tick: which second of which race it is
 * (showNow), then each car's place in it (raceAt). Nothing is kept
 * from one frame to the next, so a frame that is drawn late, or a
 * board that was not drawn at all for a while, shows the race where it
 * has got to.
 */
function Cars() {
  const refs = useRef<(THREE.Group | null)[]>([null, null, null, null]);
  const holds = useMemo(() => CARS.map((_c, i) => (g: THREE.Group | null) => { refs.current[i] = g; }), []);
  const tick = useMemo(
    () => (t: number) => {
      showNow(t);
      const s = SHOW.s;
      for (let i = 0; i < CARS.length; i++) {
        const g = refs.current[i];
        if (!g) continue;
        const heading = raceAt(s, SHOW.from, SHOW.to, i, P);
        // A toy on a track: while it is going it rocks a little on its wheels.
        const going = s > RACE.gridSeconds && s < RACE.gridSeconds + RACE.raceSeconds + RACE.coolSeconds ? 1 : 0;
        g.position.set(P.x, GROUND + 0.016 + going * 0.003 * Math.sin(s * 9 + i * 2), P.z);
        g.rotation.set(0, heading, going * 0.02 * Math.sin(s * 4.1 + i));
      }
    },
    [],
  );
  useSceneryTick(tick);
  useLayoutEffect(() => tick(0), [tick]);
  return (
    <group>
      {CARS.map((_car, i) => (
        <CarBody key={i} index={i} hold={holds[i]} />
      ))}
    </group>
  );
}

/* ── the marshal ──────────────────────────────────────────────────── */

const SKIN = '#e9bf9a';
/** Where his flag hand is, from his feet, before he is scaled; his own +z is the way he faces. */
export const FLAG_HAND = { x: 0.1, y: 0.42, z: 0.16 } as const;
/** How far he turns with the flag as he waves it, in radians. */
export const BODY_TURN = 0.2;
/** How far the end of the flag is from his hand. */
export const FLAG_REACH = 0.4;

/** The marshal, standing on the origin and facing +z: white overalls, a coral sash and cap, one arm out with the flag. */
function marshalParts(): Part[] {
  const parts: Part[] = [];
  for (const s of [-1, 1]) {
    parts.push({ g: cyl(0.036, 0.04, 0.2, 8), p: [s * 0.045, 0.1, 0], c: NAVY });
    parts.push({ g: box(0.06, 0.03, 0.1), p: [s * 0.045, 0.015, 0.02], c: '#2a2e38' });
  }
  parts.push({ g: cyl(0.075, 0.09, 0.24, 12), p: [0, 0.31, 0], c: WHITE });
  parts.push({ g: cyl(0.092, 0.092, 0.035, 12), p: [0, 0.22, 0], c: CORAL });
  // His shoulders, wide, because the camera is overhead: they are most of him.
  parts.push({ g: ball(0.5, 12, 8), p: [0, 0.41, 0], s: [0.25, 0.09, 0.13], c: WHITE });
  parts.push({ g: box(0.045, 0.012, 0.14), p: [-0.04, 0.458, 0], r: [0, 0, 0], c: CORAL });
  // The arm that rests, and the arm that holds the flag out.
  parts.push(rod([-0.11, 0.4, 0], [-0.13, 0.22, 0.03], 0.03, WHITE, 0.026, 7));
  parts.push({ g: ball(0.03, 8, 6), p: [-0.13, 0.2, 0.03], c: SKIN });
  parts.push(rod([0.11, 0.41, 0], [FLAG_HAND.x, FLAG_HAND.y, FLAG_HAND.z], 0.03, WHITE, 0.026, 7));
  parts.push({ g: ball(0.032, 8, 6), p: [FLAG_HAND.x, FLAG_HAND.y, FLAG_HAND.z], c: SKIN });
  // The head, and a cap with its peak forward.
  parts.push({ g: ball(0.062, 12, 9), p: [0, 0.5, 0], c: SKIN });
  parts.push({ g: ball(0.066, 12, 9), p: [0, 0.515, -0.004], s: [1, 0.72, 1], c: CORAL });
  parts.push({ g: cyl(0.05, 0.05, 0.012, 10), p: [0, 0.515, 0.06], s: [1, 1, 0.9], c: CORAL });
  parts.push({ g: ball(0.014, 6, 5), p: [0, 0.565, -0.004], c: WHITE });
  return parts;
}

/** The flag, measured from his hand: a short stick out ahead of him and the chequered cloth beside it, lying nearly flat. */
function flagParts(): Part[] {
  const cloth = chequer(0.3, 0.3, 5, 5, WHITE, '#262a34');
  return [
    rod([0, 0, -0.04], [0, 0.03, FLAG_REACH], 0.012, '#d8c8a0', 0.01, 6),
    { g: ball(0.018, 6, 5), p: [0, 0.03, FLAG_REACH], c: '#d8c8a0' },
    { g: cloth, p: [0.155, 0.022, FLAG_REACH - 0.15], r: [0, 0, 0.12] },
  ];
}

function Marshal() {
  const flag = useRef<THREE.Group | null>(null);
  const bodyRef = useRef<THREE.Group | null>(null);
  const body = useBuilt(() => fuse(marshalParts()));
  const cloth = useBuilt(() => fuse(flagParts()));
  const tick = useMemo(
    () => (t: number) => {
      showNow(t);
      const s = SHOW.s;
      const w = waveAt(s);
      // Kept along the top of the wall; brought out over the line and waved as the winner comes in.
      if (flag.current) flag.current.rotation.set(0.1 * Math.abs(w), flagYaw(s), 0);
      // He turns a little with it.
      if (bodyRef.current) bodyRef.current.rotation.y = w * BODY_TURN;
    },
    [],
  );
  useSceneryTick(tick);
  useLayoutEffect(() => tick(0), [tick]);
  // His own +z is the world's: he faces out over the track, toward the player, his back to the tray.
  return (
    <group position={[MARSHAL.x, MARSHAL.y, MARSHAL.z]} scale={MARSHAL_SCALE}>
      <group ref={bodyRef}>
        <Fused geo={body} rough={0.7} />
        <group ref={flag} position={[FLAG_HAND.x, FLAG_HAND.y, FLAG_HAND.z]}>
          <Fused geo={cloth} rough={0.8} />
        </group>
      </group>
    </group>
  );
}

export function SpeedwayLife() {
  return (
    <group>
      <Cars />
      <Marshal />
    </group>
  );
}
