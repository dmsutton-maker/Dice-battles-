import React from 'react';
import type { ArenaTheme } from './themeData';

/*
  The Butterfly House's own pieces (Season 5 of the pass, Wind & Wings):
  the props that stand round the tray and what hangs on the retreat's
  two posts. Skeleton first; each is deepened below.
*/

/** A long raised bed against the wall, planted. */
export function BorderBed({ color = '#e88aa8', seed = 0 }: { color?: string; seed?: number }) {
  void seed;
  return (
    <group>
      <mesh position={[0, 0.1, 0]}>
        <boxGeometry args={[0.44, 0.2, 1.2]} />
        <meshStandardMaterial color="#b8623c" roughness={0.9} />
      </mesh>
      <mesh position={[0, 0.26, 0]}>
        <sphereGeometry args={[0.12, 8, 6]} />
        <meshStandardMaterial color={color} roughness={0.7} />
      </mesh>
    </group>
  );
}

/** A basket of flowers hanging from an iron crook. */
export function HangingBasket({ color = '#e88aa8' }: { color?: string }) {
  return (
    <group>
      <mesh position={[0, 0.6, 0]}>
        <cylinderGeometry args={[0.03, 0.04, 1.2, 6]} />
        <meshStandardMaterial color="#f4f6f2" roughness={0.6} />
      </mesh>
      <mesh position={[0, 1.2, 0]}>
        <sphereGeometry args={[0.2, 10, 8]} />
        <meshStandardMaterial color={color} roughness={0.7} />
      </mesh>
    </group>
  );
}

/** A zinc watering can left on the path. */
export function WateringCan() {
  return (
    <group>
      <mesh position={[0, 0.2, 0]}>
        <cylinderGeometry args={[0.2, 0.22, 0.4, 12]} />
        <meshStandardMaterial color="#9fb0ad" roughness={0.4} metalness={0.5} />
      </mesh>
    </group>
  );
}

/** An orchid in a terracotta pot. */
export function Orchid({ color = '#f2d6ea' }: { color?: string }) {
  return (
    <group>
      <mesh position={[0, 0.14, 0]}>
        <cylinderGeometry args={[0.18, 0.13, 0.28, 10]} />
        <meshStandardMaterial color="#b8623c" roughness={0.9} />
      </mesh>
      <mesh position={[0, 0.55, 0]}>
        <sphereGeometry args={[0.1, 8, 6]} />
        <meshStandardMaterial color={color} roughness={0.6} />
      </mesh>
    </group>
  );
}

/** What hangs on each of the retreat's two posts: a basket of flowers. */
export function GlasshouseShelter({ theme }: { theme: ArenaTheme }) {
  const r = theme.retreat;
  return (
    <>
      <mesh position={[0, 1.3, 0]}>
        <sphereGeometry args={[0.24, 10, 8]} />
        <meshStandardMaterial color={r.canopy} roughness={0.7} />
      </mesh>
    </>
  );
}
