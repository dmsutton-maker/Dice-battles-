import React from 'react';
import { Drifters } from './seasonKit';
import type { DrifterSpec } from './seasonKit';

/*
  The Sunken Galleon's life (Reef & Deep, built 24 Dec 2026): two
  schools of fish going round the lane outside the hull at slightly
  different paces, one warm and one cool, bubbles rising out of the sea
  floor beside the walls, and weed-bits and motes of sand drifting in
  the water. All of it rides the scenery clock (sceneryClock.ts) and
  stays in the strips and the far band: nothing crosses the tray.
  "Reacts when a dice lands" is not possible from here (scenery gets no
  game state), so everything is a slow timed cycle.
*/

const LANE = { half: 3.32, zFar: -8.85, zNear: 5.55, r: 0.7 };
const OUTER = { half: 3.45, zFar: -8.95, zNear: 5.55, r: 0.7 };

const WARM: DrifterSpec = {
  shape: 'fish', count: 9, colors: ['#ff9a4a', '#ffc86a', '#ff7a5a'], size: 1.0, mode: 'lap', speed: 0.016, lane: LANE, y: 0.32, bob: 0.04, facing: -Math.PI / 2,
};
const COOL: DrifterSpec = {
  shape: 'fish', count: 8, colors: ['#6ad0e8', '#8ae0d0', '#74a8f0'], size: 0.85, mode: 'lap', speed: -0.012, lane: OUTER, y: 0.5, bob: 0.05, facing: -Math.PI / 2,
};
const BUBBLES: DrifterSpec = {
  shape: 'bubble', count: 14, colors: ['#d8f8ff', '#bfeef8'], lit: true, opacity: 0.55, size: 1.0, mode: 'rise', speed: 0.11, lane: LANE, y: 1.3, sway: 0.08,
};
const MOTES: DrifterSpec = {
  shape: 'dust', count: 16, colors: ['#e8e2c8', '#cfe8e0'], lit: true, opacity: 0.5, size: 1.0, mode: 'rise', speed: 0.035, lane: OUTER, y: 0.7, sway: 0.2,
};

/** Fish, bubbles and drifting motes round the wreck. */
export function GalleonLife() {
  return (
    <group>
      <Drifters spec={WARM} />
      <Drifters spec={COOL} />
      <Drifters spec={BUBBLES} />
      <Drifters spec={MOTES} />
    </group>
  );
}
