import React from 'react';
import { Drifters } from './seasonKit';
import type { DrifterSpec } from './seasonKit';

/*
  Crayon Valley's life (Tick & Doodle, built 24 Dec 2026): paper birds
  flapping round the lane outside the fence, drawn butterflies, a few
  leaves of green paper on the breeze, and rainbow-coloured sparkles
  floating up out of the page. All of it rides the scenery clock and
  stays in the strips and the far band.
*/

const LANE = { half: 3.32, zFar: -8.85, zNear: 5.55, r: 0.7 };
const OUTER = { half: 3.45, zFar: -8.95, zNear: 5.55, r: 0.7 };

const BIRDS: DrifterSpec = {
  shape: 'bird', count: 6, colors: ['#e0524a', '#4a8ad8', '#f0a030', '#9a62c8'], size: 1.0, mode: 'lap', speed: 0.014, lane: OUTER, y: 0.9, bob: 0.08, facing: -Math.PI / 2,
};
const BUTTERFLIES: DrifterSpec = {
  shape: 'moth', count: 6, colors: ['#e87aaa', '#f2d64a', '#58b8d8'], size: 1.0, mode: 'lap', speed: -0.008, lane: LANE, y: 0.5, bob: 0.06, facing: -Math.PI / 2,
};
const LEAVES: DrifterSpec = {
  shape: 'leaf', count: 8, colors: ['#58b858', '#3f9a4a', '#8ad060'], size: 1.1, mode: 'lap', speed: 0.005, lane: OUTER, y: 0.25, bob: 0.03,
};
const SPARKLES: DrifterSpec = {
  shape: 'spark', count: 14, colors: ['#ffe066', '#ff9ac0', '#8ad0ff', '#a0e890'], lit: true, size: 0.7, mode: 'rise', speed: 0.1, lane: LANE, y: 1.1, sway: 0.08,
};

/** Birds, butterflies, leaves and sparkles over the page. */
export function CrayonvalleyLife() {
  return (
    <group>
      <Drifters spec={BIRDS} />
      <Drifters spec={BUTTERFLIES} />
      <Drifters spec={LEAVES} />
      <Drifters spec={SPARKLES} />
    </group>
  );
}
