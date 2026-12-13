import React from 'react';
import type { ArenaTheme } from './themeData';

export function DryStoneWall() { return <group />; }
export function MillCorner({ theme }: { theme: ArenaTheme }) { return <group><mesh position={[0, 0.5, 0]}><cylinderGeometry args={[0.3, 0.4, 1, 10]} /><meshStandardMaterial color={theme.tower.body} /></mesh></group>; }
export function SaplingShelter({ theme }: { theme: ArenaTheme }) { return <group><mesh position={[0, 1.5, 0]}><sphereGeometry args={[0.4, 8, 6]} /><meshStandardMaterial color={theme.retreat.canopy} /></mesh></group>; }
export function WindSock({ seed = 0 }: { seed?: number }) { return <group><mesh position={[0, 0.6, 0]}><cylinderGeometry args={[0.03, 0.03, 1.2, 6]} /><meshStandardMaterial color="#ffffff" /></mesh></group>; }
export function OakTree() { return <group />; }
export function PicnicRug({ seed = 0, side = 0 }: { seed?: number; side?: number }) { return <group />; }
export function Dandelions({ seed = 0 }: { seed?: number }) { return <group />; }
export function HillWindmill() { return <group />; }
