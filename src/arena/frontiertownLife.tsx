import React from 'react';
import { Drifters } from './seasonKit';
import type { DrifterSpec } from './seasonKit';

/*
  Frontier Town's life (Frontier & Fortune, built 24 Dec 2026):
  tumbleweeds rolling slowly round the lane outside the rail, hawks
  going round the far band, dust drifting along the street and a few
  embers lifting off a campfire. All of it rides the scenery clock and
  stays in the strips and the far band.
*/

const LANE = { half: 3.32, zFar: -8.85, zNear: 5.55, r: 0.7 };
const OUTER = { half: 3.45, zFar: -8.95, zNear: 5.55, r: 0.7 };

const TUMBLE: DrifterSpec = {
  shape: 'dust', count: 7, colors: ['#c8a868', '#b89858'], opacity: 0.9, size: 1.6, mode: 'lap', speed: 0.007, lane: OUTER, y: 0.2, bob: 0.03, spin: 0.5,
};
const HAWKS: DrifterSpec = {
  shape: 'bird', count: 4, colors: ['#6a4a34', '#8a6444'], size: 1.2, mode: 'lap', speed: 0.01, lane: OUTER, y: 1.1, bob: 0.1, facing: -Math.PI / 2,
};
const DUST: DrifterSpec = {
  shape: 'dust', count: 12, colors: ['#e0c898'], opacity: 0.4, size: 1.0, mode: 'rise', speed: 0.04, lane: OUTER, y: 1.2, sway: 0.12,
};
const EMBERS: DrifterSpec = {
  shape: 'spark', count: 10, colors: ['#ffb040', '#ff8a30'], lit: true, size: 0.6, mode: 'rise', speed: 0.1, lane: LANE, y: 1.0, sway: 0.06,
};

/** Tumbleweeds, hawks, dust and embers about the street. */
export function FrontiertownLife() {
  return (
    <group>
      <Drifters spec={TUMBLE} />
      <Drifters spec={HAWKS} />
      <Drifters spec={DUST} />
      <Drifters spec={EMBERS} />
    </group>
  );
}
