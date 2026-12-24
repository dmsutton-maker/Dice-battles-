import React from 'react';
import { Drifters } from './seasonKit';
import type { DrifterSpec } from './seasonKit';

/*
  The Gold Mine's life (Frontier & Fortune, built 24 Dec 2026): bats
  round the far band, glints of gold turning in the lantern light, dust
  drifting down the tunnel and amber sparks lifting off the crystals.
  All of it rides the scenery clock and stays in the strips and the far
  band.
*/

const LANE = { half: 3.32, zFar: -8.85, zNear: 5.55, r: 0.7 };
const OUTER = { half: 3.45, zFar: -8.95, zNear: 5.55, r: 0.7 };

const BATS: DrifterSpec = {
  shape: 'bird', count: 5, colors: ['#4a3a3a', '#5a4a48'], size: 1.0, mode: 'lap', speed: 0.012, lane: OUTER, y: 1.0, bob: 0.1, facing: -Math.PI / 2,
};
const GLINTS: DrifterSpec = {
  shape: 'spark', count: 12, colors: ['#ffe070', '#ffd040', '#fff0a0'], lit: true, size: 0.6, mode: 'rise', speed: 0.08, lane: LANE, y: 1.0, sway: 0.05,
};
const DUST: DrifterSpec = {
  shape: 'dust', count: 12, colors: ['#c8b090'], opacity: 0.45, size: 0.9, mode: 'rise', speed: 0.04, lane: OUTER, y: 1.3, sway: 0.1,
};
const AMBER: DrifterSpec = {
  shape: 'flake', count: 8, colors: ['#f0a838', '#e89020'], lit: true, size: 0.7, mode: 'lap', speed: 0.005, lane: LANE, y: 0.3, bob: 0.04, spin: 0.2,
};

/** Bats, gold glints, dust and amber sparks about the tunnel. */
export function GoldmineLife() {
  return (
    <group>
      <Drifters spec={BATS} />
      <Drifters spec={GLINTS} />
      <Drifters spec={DUST} />
      <Drifters spec={AMBER} />
    </group>
  );
}
