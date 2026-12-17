import { clearance, type FloorPoint } from './targetSpot';
import type { ObstacleLayout } from './obstacles';
import { TUNING } from './tuning';

/**
 * Where the two dice sit behind the home screen.
 *
 * David, 8 Dec 2026: "Make the background be whatever dice and arena you
 * have selected and make a couple different scenes or positions that the
 * dice can be in." The home screen is the board itself now, so the dice
 * are part of the picture, and two dice parked on their start spots
 * every time is a photograph of nothing happening.
 *
 * Each scene is an arrangement of the pair (side by side, stacked, one
 * tipped up against the other...). It is placed in the far half of the
 * courtyard, which is the part the menu leaves uncovered, clear of this
 * round's hill and pond, and each die shows a face picked at random.
 *
 * Looks only. The dice are put back on their start spots before
 * anything is thrown (DiceScene), and nothing here reaches a battle.
 * No three.js in this file: the headless tests read it.
 */

/** x, y, z, w. */
export type Quat = [number, number, number, number];

export interface DiePose {
  x: number;
  y: number;
  z: number;
  quat: Quat;
}

export type MenuSceneId = 'pair' | 'stack' | 'tipped' | 'apart' | 'diamonds';

export interface MenuScene {
  id: MenuSceneId;
  dice: [DiePose, DiePose];
}

export const MENU_SCENE_IDS: MenuSceneId[] = ['pair', 'stack', 'tipped', 'apart', 'diamonds'];

const M = TUNING.menuScene;
/** The side of a die AS DRAWN on the home screen (it is drawn bigger). */
const S = TUNING.dieSize * M.scale;
const H = S / 2;
const DEG = Math.PI / 180;

function axisAngle(x: number, y: number, z: number, radians: number): Quat {
  const s = Math.sin(radians / 2);
  return [x * s, y * s, z * s, Math.cos(radians / 2)];
}

/** Two turns as one: `b` first, then `a`. */
function mul(a: Quat, b: Quat): Quat {
  const [ax, ay, az, aw] = a;
  const [bx, by, bz, bw] = b;
  return [
    aw * bx + ax * bw + ay * bz - az * by,
    aw * by - ax * bz + ay * bw + az * bx,
    aw * bz + ax * by - ay * bx + az * bw,
    aw * bw - ax * bx - ay * by - az * bz,
  ];
}

/** The six ways up a die can sit flat, one per face. */
const FACE_UP: Quat[] = [
  [0, 0, 0, 1],
  axisAngle(1, 0, 0, 90 * DEG),
  axisAngle(1, 0, 0, -90 * DEG),
  axisAngle(1, 0, 0, 180 * DEG),
  axisAngle(0, 0, 1, 90 * DEG),
  axisAngle(0, 0, 1, -90 * DEG),
];

/** One die of a scene, relative to the scene's own middle. */
interface Part {
  dx: number;
  dz: number;
  y: number;
  /** Turn about the upright axis, in degrees. */
  yaw: number;
  /** Tipped up on an edge by this many degrees, about the z axis. */
  tip?: number;
}

/*
  "tipped": a cube turned 45 degrees about a level axis stands on one
  edge, S / sqrt(2) high at its middle and reaching S / sqrt(2) to each
  side. Set that far from the flat die's face and the upper edge of the
  one rests against the side of the other.
*/
const R = S / Math.SQRT2;

const SCENES: Record<MenuSceneId, [Part, Part]> = {
  pair: [
    { dx: -0.68 * S, dz: 0, y: H, yaw: 12 },
    { dx: 0.68 * S, dz: 0.16 * S, y: H, yaw: -20 },
  ],
  stack: [
    { dx: 0, dz: 0, y: H, yaw: 8 },
    { dx: 0.05 * S, dz: 0.03 * S, y: H + S, yaw: 38 },
  ],
  tipped: [
    { dx: -(H + R) / 2, dz: 0, y: H, yaw: 0 },
    { dx: (H + R) / 2, dz: 0.05 * S, y: R, yaw: 0, tip: 45 },
  ],
  apart: [
    { dx: -0.85 * S, dz: 0.4 * S, y: H, yaw: 30 },
    { dx: 0.8 * S, dz: -0.45 * S, y: H, yaw: -15 },
  ],
  diamonds: [
    { dx: -R - 0.02, dz: 0, y: H, yaw: 45 },
    { dx: R + 0.02, dz: 0, y: H, yaw: 45 },
  ],
};

function poseOf(part: Part, at: FloorPoint, face: Quat): DiePose {
  let quat = mul(axisAngle(0, 1, 0, part.yaw * DEG), face);
  if (part.tip) quat = mul(axisAngle(0, 0, 1, part.tip * DEG), quat);
  return { x: at.x + part.dx, y: part.y, z: at.z + part.dz, quat };
}

/**
 * How much room the worst-placed die of a scene has: from the hill and
 * the pond, and from the walls. A die turned on the spot reaches 0.71 of
 * a side from its middle, so that is what a wall has to be clear of.
 * Negative means something is in the way.
 */
function room(parts: [Part, Part], at: FloorPoint, layout: ObstacleLayout): number {
  const reach = S * 0.72;
  const halfW = TUNING.tray.innerWidth / 2;
  const halfD = TUNING.tray.innerDepth / 2;
  return Math.min(
    ...parts.map((p) => {
      const x = at.x + p.dx;
      const z = at.z + p.dz;
      return Math.min(
        clearance({ x, z }, M.dieRoom, layout),
        halfW - Math.abs(x) - reach,
        halfD - Math.abs(z) - reach,
      );
    }),
  );
}

interface Stretch {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

/** The stretch of floor a scene's middle sits on when nothing is in the way. */
export function menuSceneBounds(): Stretch {
  return { minX: -M.halfWidth, maxX: M.halfWidth, minZ: M.farZ, maxZ: M.nearZ };
}

/**
 * Anywhere in the courtyard, for a round whose hill or pond has taken
 * the usual spot. Still the far end first where it can be: the tries
 * below keep the best-placed one, and "best" breaks ties towards the jail.
 */
function anywhere(): Stretch {
  const edge = S * 0.72;
  const halfW = TUNING.tray.innerWidth / 2 - edge;
  const halfD = TUNING.tray.innerDepth / 2 - edge;
  return { minX: -halfW, maxX: halfW, minZ: -halfD, maxZ: halfD };
}

/** The best place found for a scene in a stretch, and how much room it has. */
function place(
  parts: [Part, Part],
  b: Stretch,
  layout: ObstacleLayout,
  rand: () => number,
): { at: FloorPoint; room: number } {
  // The first try is the middle of the stretch: on a board with nothing
  // in the way the dice sit centred rather than wherever chance put them.
  let best: FloorPoint = { x: (b.minX + b.maxX) / 2, z: (b.minZ + b.maxZ) / 2 };
  let bestRoom = room(parts, best, layout);
  for (let i = 1; i < M.tries && bestRoom < 0; i++) {
    const at = {
      x: b.minX + rand() * (b.maxX - b.minX),
      z: b.minZ + rand() * (b.maxZ - b.minZ),
    };
    const r = room(parts, at, layout);
    if (r > bestRoom) {
      bestRoom = r;
      best = at;
    }
  }
  return { at: best, room: bestRoom };
}

/**
 * A scene for the home screen: not the one shown last time, set down
 * clear of the hill, the pond and the walls.
 *
 * The far courtyard first, with the arrangement chance picked. If this
 * round's hill or pond is sitting there, the same arrangement anywhere
 * it fits; and if it fits nowhere, the stack, which stands on one die's
 * worth of floor and always fits somewhere.
 */
export function pickMenuScene(
  layout: ObstacleLayout,
  rand: () => number = Math.random,
  previous: MenuSceneId | null = null,
): MenuScene {
  const choices = MENU_SCENE_IDS.filter((id) => id !== previous);
  const picked = choices[Math.min(Math.floor(rand() * choices.length), choices.length - 1)];
  let id: MenuSceneId = picked;
  let spot = place(SCENES[id], menuSceneBounds(), layout, rand);
  if (spot.room < 0) spot = better(spot, place(SCENES[id], anywhere(), layout, rand));
  if (spot.room < 0 && id !== 'stack') {
    const stack = place(SCENES.stack, anywhere(), layout, rand);
    if (stack.room > spot.room) {
      id = 'stack';
      spot = stack;
    }
  }
  const parts = SCENES[id];
  const face = () => FACE_UP[Math.min(Math.floor(rand() * 6), 5)];
  return { id, dice: [poseOf(parts[0], spot.at, face()), poseOf(parts[1], spot.at, face())] };
}

function better<T extends { room: number }>(a: T, b: T): T {
  return b.room > a.room ? b : a;
}
