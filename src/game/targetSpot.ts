import { TUNING } from './tuning';
import { MOAT, MOUND, type ObstacleLayout } from './obstacles';
import type { ColorDef } from './colors';

/**
 * THE TARGET SPOT: a glowing ring on the battlefield. A die that comes to
 * rest with its centre inside it is WILD.
 *
 * David, 3 Dec 2026, from friends' feedback: "there's no skill in the
 * game and a game that's entirely luck gets boring". The throw can
 * already be aimed (a swipe sends the dice the way you swiped, harder
 * for a bigger throw — aim.ts), but where the dice stopped never
 * mattered. The ring makes it matter. David, 8 Dec 2026: "Build the
 * target spot idea just for TestFlight" — see testflight.ts for the gate.
 *
 * THE RULE, in one line each:
 * - One die in the ring: it copies the other die's colour, but only when
 *   that colour helps you. A copy that would do nothing, or hurt (an
 *   already-freed colour in Ultimate sends it back to jail), is not made.
 * - Both dice in the ring: they become a colour you still need.
 * - Neither: the throw counts exactly as it always has.
 *
 * Pure, so the tests can walk it: no React, no physics, no randomness
 * except the `rand` handed in.
 */

export interface TargetSpot {
  x: number;
  z: number;
  radius: number;
}

export interface FloorPoint {
  x: number;
  z: number;
}

const T = TUNING.targetSpot;

/** The rectangle the ring's centre may sit in. */
export function targetBounds(radius: number = T.radius) {
  const halfW = TUNING.tray.innerWidth / 2 - radius - T.wallMargin;
  const halfD = TUNING.tray.innerDepth / 2 - radius - T.wallMargin;
  return { minX: -halfW, maxX: halfW, minZ: -halfD, maxZ: Math.min(halfD, T.farthestZ) };
}

/**
 * How much room a centre leaves to the nearest hazard edge (negative
 * means the ring overlaps it). Infinity with no hazards.
 */
export function clearance(p: FloorPoint, radius: number, layout: ObstacleLayout): number {
  let room = Infinity;
  if (layout.mound) {
    const d = Math.hypot(p.x - layout.mound.x, p.z - layout.mound.z);
    room = Math.min(room, d - MOUND.radius - radius);
  }
  if (layout.moat) {
    const half = MOAT.size / 2;
    // Distance from the point to the square hole.
    const dx = Math.max(Math.abs(p.x - layout.moat.x) - half, 0);
    const dz = Math.max(Math.abs(p.z - layout.moat.z) - half, 0);
    room = Math.min(room, Math.hypot(dx, dz) - radius);
  }
  return room;
}

/**
 * Where the ring goes next: somewhere ahead of the dice, inside the
 * walls, clear of the mound and the moat, and not on top of where it
 * just was (so every throw asks for a fresh aim).
 */
export function pickTargetSpot(
  layout: ObstacleLayout,
  rand: () => number = Math.random,
  previous: FloorPoint | null = null,
): TargetSpot {
  const radius = T.radius;
  const b = targetBounds(radius);
  let best: FloorPoint = { x: 0, z: (b.minZ + b.maxZ) / 2 };
  let bestScore = -Infinity;
  for (let i = 0; i < T.tries; i++) {
    const p = {
      x: b.minX + rand() * (b.maxX - b.minX),
      z: b.minZ + rand() * (b.maxZ - b.minZ),
    };
    const room = clearance(p, radius, layout) - T.hazardMargin;
    const moved = previous ? Math.hypot(p.x - previous.x, p.z - previous.z) : Infinity;
    // Clear of hazards first, then far enough from the last ring.
    const score = Math.min(room, 0) * 100 + Math.min(moved, radius * 3);
    if (room >= 0 && moved >= radius * 3) return { ...p, radius };
    if (score > bestScore) {
      bestScore = score;
      best = p;
    }
  }
  return { ...best, radius };
}

/** Is a die resting at `p` in the ring? Its centre has to be inside. */
export function inTarget(spot: TargetSpot, p: FloorPoint): boolean {
  return Math.hypot(p.x - spot.x, p.z - spot.z) <= spot.radius;
}

export interface TargetResult {
  /** The faces to score, after the ring has had its say. */
  faces: ColorDef[];
  /** How many dice stopped in the ring (0, 1 or 2). */
  hits: number;
  /** True when the ring turned a non-match into a match. */
  wild: boolean;
}

/**
 * What a settled throw counts as. `helps(color)` says whether matching
 * that colour is good for the player right now (a prisoner of it still
 * in jail, or in Color War, your own colour still in jail). `needed` is
 * the colours that would help, in the order to prefer them.
 */
export function applyTarget(
  faces: ColorDef[],
  resting: FloorPoint[],
  spot: TargetSpot | null,
  helps: (color: ColorDef) => boolean,
  needed: ColorDef[],
): TargetResult {
  if (!spot || faces.length !== 2 || resting.length !== 2) {
    return { faces, hits: 0, wild: false };
  }
  const hit = resting.map((p) => inTarget(spot, p));
  const hits = hit.filter(Boolean).length;
  if (hits === 0 || faces[0].id === faces[1].id) return { faces, hits, wild: false };
  if (hits === 1) {
    const other = hit[0] ? faces[1] : faces[0];
    if (!helps(other)) return { faces, hits, wild: false };
    return { faces: [other, other], hits, wild: true };
  }
  // Both in the ring: a colour you still need, preferring one already showing.
  const pick = faces.find(helps) ?? needed[0];
  if (!pick) return { faces, hits, wild: false };
  return { faces: [pick, pick], hits, wild: true };
}
