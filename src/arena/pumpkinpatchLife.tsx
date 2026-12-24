import React from 'react';
import { Drifters } from './seasonKit';
import type { DrifterSpec } from './seasonKit';

/*
  The Pumpkin Patch's life (Harvest & Haunt, built 24 Dec 2026): fall
  leaves turning slowly round the lane outside the fence, crows going
  round the far band, fireflies rising out of the field and a few
  moths. All of it rides the scenery clock and stays in the strips and
  the far band.
*/

const LANE = { half: 3.32, zFar: -8.85, zNear: 5.55, r: 0.7 };
const OUTER = { half: 3.45, zFar: -8.95, zNear: 5.55, r: 0.7 };

const LEAVES: DrifterSpec = {
  shape: 'leaf', count: 14, colors: ['#e8872a', '#c8381e', '#e8a02a', '#a8481e'], size: 1.2, mode: 'lap', speed: 0.006, lane: OUTER, y: 0.3, bob: 0.05,
};
const CROWS: DrifterSpec = {
  shape: 'bird', count: 5, colors: ['#2a2a34', '#3a3a46'], size: 1.1, mode: 'lap', speed: 0.011, lane: OUTER, y: 1.0, bob: 0.08, facing: -Math.PI / 2,
};
const FIREFLIES: DrifterSpec = {
  shape: 'spark', count: 12, colors: ['#e8f08a', '#f0e070'], lit: true, size: 0.6, mode: 'rise', speed: 0.08, lane: LANE, y: 1.0, sway: 0.1,
};
const MOTHS: DrifterSpec = {
  shape: 'moth', count: 5, colors: ['#e8d8b0', '#d8c090'], size: 0.9, mode: 'lap', speed: -0.007, lane: LANE, y: 0.5, bob: 0.06, facing: -Math.PI / 2,
};

/** Leaves, crows, fireflies and moths over the field. */
export function PumpkinpatchLife() {
  return (
    <group>
      <Drifters spec={LEAVES} />
      <Drifters spec={CROWS} />
      <Drifters spec={FIREFLIES} />
      <Drifters spec={MOTHS} />
    </group>
  );
}
