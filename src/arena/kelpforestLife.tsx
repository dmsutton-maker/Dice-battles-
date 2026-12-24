import React from 'react';
import { Drifters } from './seasonKit';
import type { DrifterSpec } from './seasonKit';

/*
  The Kelp Forest's life (Reef & Deep, built 24 Dec 2026): a bright
  school of silver fish going round the lane outside the rocks, a second
  of small yellow ones the other way, loose blades of kelp turning
  slowly along the far band, and bubbles rising out of the sand beside
  the walls. All of it rides the scenery clock and stays in the strips
  and the far band. Scenery gets no game state, so it is a timed cycle.
*/

const LANE = { half: 3.32, zFar: -8.85, zNear: 5.55, r: 0.7 };
const OUTER = { half: 3.45, zFar: -8.95, zNear: 5.55, r: 0.7 };

const SILVER: DrifterSpec = {
  shape: 'fish', count: 12, colors: ['#e6eef0', '#cfdde2', '#f4f8f6'], size: 0.8, mode: 'lap', speed: 0.017, lane: OUTER, y: 0.4, bob: 0.05, facing: -Math.PI / 2,
};
const YELLOW: DrifterSpec = {
  shape: 'fish', count: 6, colors: ['#f2d25a', '#e8b84a'], size: 0.9, mode: 'lap', speed: -0.012, lane: LANE, y: 0.26, bob: 0.04, facing: -Math.PI / 2,
};
const BLADES: DrifterSpec = {
  shape: 'leaf', count: 9, colors: ['#5a8f3a', '#4a7f34', '#6aa044'], size: 1.3, mode: 'lap', speed: 0.004, lane: OUTER, y: 0.2, bob: 0.03,
};
const BUBBLES: DrifterSpec = {
  shape: 'bubble', count: 12, colors: ['#d8f8ff', '#bfeef8'], lit: true, opacity: 0.55, size: 1.0, mode: 'rise', speed: 0.1, lane: LANE, y: 1.2, sway: 0.08,
};

/** Fish, loose kelp and bubbles round the forest. */
export function KelpforestLife() {
  return (
    <group>
      <Drifters spec={SILVER} />
      <Drifters spec={YELLOW} />
      <Drifters spec={BLADES} />
      <Drifters spec={BUBBLES} />
    </group>
  );
}
