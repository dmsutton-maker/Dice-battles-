import React from 'react';
import type { ArenaTheme } from './themeData';

/*
  Rainforest Falls' own pieces, Season 3 of the pass, Rumble & Rain
  (built 11 Dec 2026): the log wall, the stumps on the far corners, what
  stands round the tray and the stilt hut on the retreat's two posts.
  The rain, the frogs, the toucan, the butterflies and the mist are the
  life's (rainforestLife.tsx).
*/

/** The wall: mossy logs lying along the top of all four walls. */
export function LogWall() {
  return null;
}

/** A far corner: a tree stump with giant leaves for a roof. */
export function StumpCorner({ theme }: { theme: ArenaTheme }) {
  return (
    <mesh position={[0, 1.6, 0]}>
      <cylinderGeometry args={[0.34, 0.4, 0.4, 9]} />
      <meshStandardMaterial color={theme.tower.body} roughness={0.95} />
    </mesh>
  );
}

/** The retreat's shelter: a hut on stilts with a palm-leaf roof. */
export function StiltHut({ theme }: { theme: ArenaTheme }) {
  return (
    <mesh position={[0, 1.5, 0]}>
      <boxGeometry args={[0.6, 0.12, 0.5]} />
      <meshStandardMaterial color={theme.retreat.canopy} roughness={1} />
    </mesh>
  );
}

/** The waterfall. */
export function Falls() {
  return (
    <mesh position={[0, 0.6, 0]}>
      <boxGeometry args={[1.8, 1.2, 1.2]} />
      <meshStandardMaterial color="#6f756a" roughness={1} />
    </mesh>
  );
}

/** A giant fern. */
export function GiantFern({ seed = 0 }: { seed?: number }) {
  return (
    <mesh position={[0, 0.2, 0]} rotation={[0, seed, 0]}>
      <coneGeometry args={[0.4, 0.4, 7]} />
      <meshStandardMaterial color="#4f9a4a" roughness={0.9} />
    </mesh>
  );
}

/** A clump of big tropical leaves. */
export function BigLeaf({ seed = 0 }: { seed?: number }) {
  return (
    <mesh position={[0, 0.25, 0]} rotation={[0, seed, 0]}>
      <sphereGeometry args={[0.35, 8, 6]} />
      <meshStandardMaterial color="#3f8a4a" roughness={0.8} />
    </mesh>
  );
}

/** A mossy log with mushrooms growing on it. */
export function MushroomLog({ seed = 0 }: { seed?: number }) {
  return (
    <mesh position={[0, 0.14, 0]} rotation={[Math.PI / 2, 0, seed]}>
      <cylinderGeometry args={[0.14, 0.15, 0.9, 9]} />
      <meshStandardMaterial color="#6a5238" roughness={1} />
    </mesh>
  );
}

/** Vines hanging from a leaning bough. */
export function VinePost({ seed = 0 }: { seed?: number }) {
  return (
    <mesh position={[0, 0.5, 0]} rotation={[0, seed, 0.1]}>
      <cylinderGeometry args={[0.05, 0.07, 1.0, 7]} />
      <meshStandardMaterial color="#5e4a34" roughness={1} />
    </mesh>
  );
}
