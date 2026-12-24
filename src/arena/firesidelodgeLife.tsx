import React from 'react';
import { Drifters } from './seasonKit';
import type { DrifterSpec } from './seasonKit';

/*
  The Fireside Lodge's life (Fireside & Flurry, built 24 Dec 2026):
  snowflakes drifting past the windows round the lane outside the
  walls, embers rising off the fire, little robins going round the far
  band and warm dust turning in the lamplight. All of it rides the
  scenery clock and stays in the strips and the far band.
*/

const LANE = { half: 3.32, zFar: -8.85, zNear: 5.55, r: 0.7 };
const OUTER = { half: 3.45, zFar: -8.95, zNear: 5.55, r: 0.7 };

const FLAKES: DrifterSpec = {
  shape: 'flake', count: 14, colors: ['#ffffff', '#e8f4ff'], lit: true, size: 0.8, mode: 'rise', speed: 0.05, lane: OUTER, y: 1.3, sway: 0.15, spin: 0.2,
};
const EMBERS: DrifterSpec = {
  shape: 'spark', count: 10, colors: ['#ffb040', '#ff8a30'], lit: true, size: 0.6, mode: 'rise', speed: 0.1, lane: LANE, y: 1.0, sway: 0.06,
};
const ROBINS: DrifterSpec = {
  shape: 'bird', count: 4, colors: ['#b04a3a', '#8a5a3a'], size: 0.9, mode: 'lap', speed: 0.011, lane: OUTER, y: 0.9, bob: 0.08, facing: -Math.PI / 2,
};
const DUST: DrifterSpec = {
  shape: 'dust', count: 10, colors: ['#f0d8a8'], opacity: 0.4, size: 0.9, mode: 'rise', speed: 0.035, lane: LANE, y: 1.2, sway: 0.1,
};

/** Snowflakes, embers, robins and warm dust about the lodge. */
export function FiresidelodgeLife() {
  return (
    <group>
      <Drifters spec={FLAKES} />
      <Drifters spec={EMBERS} />
      <Drifters spec={ROBINS} />
      <Drifters spec={DUST} />
    </group>
  );
}
