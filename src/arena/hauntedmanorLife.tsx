import React from 'react';
import { Drifters } from './seasonKit';
import type { DrifterSpec } from './seasonKit';

/*
  The Haunted Manor's life (Harvest & Haunt, built 24 Dec 2026): small
  friendly ghosts floating slowly round the lane outside the walls,
  bats going round the far band, wisps of purple light rising and a few
  moths. All of it rides the scenery clock and stays in the strips and
  the far band.
*/

const LANE = { half: 3.32, zFar: -8.85, zNear: 5.55, r: 0.7 };
const OUTER = { half: 3.45, zFar: -8.95, zNear: 5.55, r: 0.7 };

const GHOSTS: DrifterSpec = {
  shape: 'ghost', count: 6, colors: ['#eef2ff', '#d8e0ff'], lit: true, opacity: 0.85, size: 1.1, mode: 'lap', speed: 0.006, lane: OUTER, y: 0.7, bob: 0.1,
};
const BATS: DrifterSpec = {
  shape: 'bird', count: 6, colors: ['#5a3a82', '#3a2a5a'], size: 1.0, mode: 'lap', speed: 0.014, lane: OUTER, y: 1.0, bob: 0.1, facing: -Math.PI / 2,
};
const WISPS: DrifterSpec = {
  shape: 'spark', count: 12, colors: ['#c8a0ff', '#a0e0ff', '#a0ff98'], lit: true, size: 0.7, mode: 'rise', speed: 0.09, lane: LANE, y: 1.1, sway: 0.1,
};
const MOTHS: DrifterSpec = {
  shape: 'moth', count: 5, colors: ['#d8c8f0', '#c0b0e0'], size: 0.9, mode: 'lap', speed: -0.008, lane: LANE, y: 0.5, bob: 0.06, facing: -Math.PI / 2,
};

/** Ghosts, bats, wisps and moths about the hall. */
export function HauntedmanorLife() {
  return (
    <group>
      <Drifters spec={GHOSTS} />
      <Drifters spec={BATS} />
      <Drifters spec={WISPS} />
      <Drifters spec={MOTHS} />
    </group>
  );
}
