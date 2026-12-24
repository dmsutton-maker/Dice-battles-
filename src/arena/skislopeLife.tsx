import React from 'react';
import { Drifters } from './seasonKit';
import type { DrifterSpec } from './seasonKit';

/*
  The Ski Slope's life (Fireside & Flurry, built 24 Dec 2026):
  snowflakes drifting down round the lane outside the fence, snow
  birds going round the far band, sparkles of sun on the snow and
  loose powder lifting off the drifts. All of it rides the scenery
  clock and stays in the strips and the far band.
*/

const LANE = { half: 3.32, zFar: -8.85, zNear: 5.55, r: 0.7 };
const OUTER = { half: 3.45, zFar: -8.95, zNear: 5.55, r: 0.7 };

const FLAKES: DrifterSpec = {
  shape: 'flake', count: 16, colors: ['#ffffff', '#e0f0ff'], lit: true, size: 0.8, mode: 'rise', speed: 0.05, lane: OUTER, y: 1.3, sway: 0.15, spin: 0.2,
};
const BIRDS: DrifterSpec = {
  shape: 'bird', count: 4, colors: ['#e8eef4', '#c8d4e0'], size: 1.0, mode: 'lap', speed: 0.011, lane: OUTER, y: 1.0, bob: 0.1, facing: -Math.PI / 2,
};
const SPARKLES: DrifterSpec = {
  shape: 'spark', count: 12, colors: ['#ffffff', '#cfeaff'], lit: true, size: 0.5, mode: 'rise', speed: 0.07, lane: LANE, y: 0.8, sway: 0.05,
};
const POWDER: DrifterSpec = {
  shape: 'dust', count: 10, colors: ['#f4f8ff'], opacity: 0.5, size: 1.0, mode: 'rise', speed: 0.04, lane: OUTER, y: 1.0, sway: 0.12,
};

/** Flakes, snow birds, sparkles and powder over the slope. */
export function SkislopeLife() {
  return (
    <group>
      <Drifters spec={FLAKES} />
      <Drifters spec={BIRDS} />
      <Drifters spec={SPARKLES} />
      <Drifters spec={POWDER} />
    </group>
  );
}
