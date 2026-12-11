import React from 'react';
import type { ArenaTheme } from './themeData';

/*
  Lighthouse Point's own pieces (Rumble & Rain, built 11 Dec 2026):
  the props that stand round the tray and the retreat's shelter.
  Skeleton: one plain shape each, deepened below.
*/

/** A coil of rope on the ground. */
export function RopeCoil({ seed = 0 }: { seed?: number }) {
  void seed;
  return (
    <mesh position={[0, 0.08, 0]} rotation={[-Math.PI / 2, 0, 0]}>
      <torusGeometry args={[0.3, 0.08, 6, 18]} />
      <meshStandardMaterial color="#d8c9a0" roughness={0.95} />
    </mesh>
  );
}

/** Lobster pots, stacked. */
export function Creels({ seed = 0 }: { seed?: number }) {
  void seed;
  return (
    <mesh position={[0, 0.18, 0]}>
      <boxGeometry args={[0.7, 0.36, 0.45]} />
      <meshStandardMaterial color="#8a6a48" roughness={0.9} />
    </mesh>
  );
}

/** A buoy. */
export function Buoy({ color = '#9a4a3a', seed = 0 }: { color?: string; seed?: number }) {
  void seed;
  return (
    <mesh position={[0, 0.3, 0]}>
      <coneGeometry args={[0.26, 0.6, 12]} />
      <meshStandardMaterial color={color} roughness={0.7} />
    </mesh>
  );
}

/** A tuft of sea grass. */
export function SeaGrass({ seed = 0 }: { seed?: number }) {
  void seed;
  return (
    <mesh position={[0, 0.2, 0]}>
      <coneGeometry args={[0.2, 0.4, 7]} />
      <meshStandardMaterial color="#8f9a62" roughness={0.95} />
    </mesh>
  );
}

/** Rocks. */
export function SeaRock({ color = '#5f666c', seed = 0 }: { color?: string; seed?: number }) {
  void seed;
  return (
    <mesh position={[0, 0.16, 0]} scale={[1, 0.6, 0.8]}>
      <dodecahedronGeometry args={[0.36, 0]} />
      <meshStandardMaterial color={color} roughness={0.95} flatShading />
    </mesh>
  );
}

/** The retreat's shelter: the lifeboat shed's roof on the post. */
export function LifeboatShelter({ theme }: { theme: ArenaTheme }) {
  return (
    <mesh position={[0, 1.44, 0]}>
      <boxGeometry args={[0.7, 0.08, 0.56]} />
      <meshStandardMaterial color={theme.retreat.canopy} roughness={0.8} />
    </mesh>
  );
}
