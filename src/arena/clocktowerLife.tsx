import React from 'react';
import { Drifters } from './seasonKit';
import type { DrifterSpec } from './seasonKit';

/*
  The Clock Tower's life (Tick & Doodle, built 24 Dec 2026): loose brass
  cogs turning slowly round the lane outside the walls, sparks lifting
  off them, dust turning in the light and pigeons going round the far
  band. All of it rides the scenery clock and stays in the strips and
  the far band.
*/

const LANE = { half: 3.32, zFar: -8.85, zNear: 5.55, r: 0.7 };
const OUTER = { half: 3.45, zFar: -8.95, zNear: 5.55, r: 0.7 };

const COGS: DrifterSpec = {
  shape: 'cog', count: 8, colors: ['#c8a45a', '#9aa3a8', '#b87333'], size: 1.0, mode: 'lap', speed: 0.008, lane: OUTER, y: 0.3, bob: 0.03, spin: 0.3,
};
const SPARKS: DrifterSpec = {
  shape: 'spark', count: 12, colors: ['#ffd98a', '#ffb25a'], lit: true, size: 0.7, mode: 'rise', speed: 0.12, lane: LANE, y: 1.0, sway: 0.05,
};
const DUST: DrifterSpec = {
  shape: 'dust', count: 10, colors: ['#e8dcc0'], opacity: 0.45, size: 0.9, mode: 'rise', speed: 0.05, lane: OUTER, y: 1.3, sway: 0.1,
};
const PIGEONS: DrifterSpec = {
  shape: 'bird', count: 5, colors: ['#8a8f98', '#a8aab0'], size: 1.0, mode: 'lap', speed: 0.012, lane: OUTER, y: 0.9, bob: 0.08, facing: -Math.PI / 2,
};

/** Cogs, sparks, dust and pigeons round the tower. */
export function ClocktowerLife() {
  return (
    <group>
      <Drifters spec={COGS} />
      <Drifters spec={SPARKS} />
      <Drifters spec={DUST} />
      <Drifters spec={PIGEONS} />
    </group>
  );
}
