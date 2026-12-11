import React, { useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { Instanced, Placement } from './Instanced';
import { useSceneryTick } from './sceneryClock';
import type { ArenaTheme } from './themeData';

/*
  Lighthouse Point's own pieces, Season 3 of the pass, Rumble & Rain
  (built 11 Dec 2026): what stands round the tray, and the shelter on
  the retreat's two posts. The walls and the two lighthouses are in
  storeBoards.tsx with the other walls; the sea, the gulls, the beam and
  the lightning are the life's (lighthouseLife.tsx).

  Everything here is the working gear of a lighthouse station: rope
  coiled by a bollard, lobster pots stacked to dry with their floats, a
  buoy riding the swell, marram grass leaning away from the wind, and
  rocks. Each prop is turned and varied by a seed made from where it
  stands, so no two are the same. Repeated parts are instanced.
*/

/** A repeatable 0..1 from a seed and a channel. Never random. */
const jit = (seed: number, k: number): number => {
  const s = Math.sin(seed * 12.9898 + k * 78.233) * 43758.5453;
  return s - Math.floor(s);
};

const HEMP = '#d8c9a0';
const HEMP_DARK = '#bba97c';
const IRON = '#2b2e34';
const BRICK = '#9a4a3a';

/**
 * Where the third lobster pot lies in a stack, the one thrown on top:
 * the middle of its base, measured from the stack's own middle before
 * the prop's scale. Over the middle, so that turning the stack does not
 * move it; the gull that sits on the pots (lighthouseLife.tsx) sits here.
 */
export const CREEL_TOP: readonly [number, number, number] = [0.02, 0.3, -0.02];
/** How high a pot stands from its base to the top of its hoops. */
export const CREEL_HEIGHT = 0.03 + 0.205 + 0.02;
/** A pot's base, across and along. */
export const CREEL_SIZE: readonly [number, number] = [0.44, 0.62];
/**
 * The two pots on the ground, end to end ALONG the wall the stack is
 * placed against (the prop's own z): [x, z, turn]. A test holds them to
 * that line, because the first stack lay across the strip and its inner
 * pot was inside the wall.
 */
export const CREEL_ROW: readonly (readonly [number, number, number])[] = [
  [-0.02, -0.41, 0.08],
  [0.03, 0.38, -0.12],
];
/** The most a stack is turned off the wall's line, either way. */
export const CREEL_TURN = 0.08;

/**
 * A mooring rope coiled down beside an iron bollard: three turns flat
 * on the ground, two more on top of them, and the end led off to the
 * bollard and round it.
 */
export function RopeCoil({ seed = 0 }: { seed?: number }) {
  const turn = jit(seed, 1) * Math.PI * 2;
  const tail = useMemo(() => {
    const out: Placement[] = [];
    // From the outside of the coil to the bollard, a lazy curve.
    let x = 0.33;
    let z = 0.02;
    let a = -1.15;
    for (let i = 0; i < 6; i++) {
      const nx = x + Math.cos(a) * 0.1;
      const nz = z + Math.sin(a) * 0.1;
      out.push({ position: [(x + nx) / 2, 0.045, (z + nz) / 2], rotation: [0, -a, Math.PI / 2], scale: [0.042, 0.12, 0.042], color: i % 2 ? HEMP : HEMP_DARK });
      x = nx;
      z = nz;
      a += 0.33;
    }
    return out;
  }, []);
  return (
    <group rotation={[0, turn, 0]}>
      {([
        [0.31, 0.045, 0.0],
        [0.215, 0.047, 0.7],
        [0.12, 0.05, 1.9],
        [0.265, 0.125, 2.6],
        [0.17, 0.13, 4.0],
      ] as const).map(([r, y, a], i) => (
        <mesh key={i} position={[(jit(seed, 3 + i) - 0.5) * 0.03, y, (jit(seed, 9 + i) - 0.5) * 0.03]} rotation={[-Math.PI / 2, 0, a]}>
          <torusGeometry args={[r, 0.045, 6, 20, Math.PI * 2 - (i === 4 ? 0.9 : 0)]} />
          <meshStandardMaterial color={i % 2 ? HEMP_DARK : HEMP} roughness={1} />
        </mesh>
      ))}
      <Instanced items={tail}>
        <cylinderGeometry args={[1, 1, 1, 6]} />
        <meshStandardMaterial color="#ffffff" roughness={1} />
      </Instanced>
      {/* The bollard: cast iron, a white band round its neck. */}
      <group position={[0.55, 0, -0.34]}>
        <mesh position={[0, 0.15, 0]}>
          <cylinderGeometry args={[0.075, 0.095, 0.3, 10]} />
          <meshStandardMaterial color={IRON} roughness={0.6} metalness={0.4} />
        </mesh>
        <mesh position={[0, 0.24, 0]}>
          <cylinderGeometry args={[0.082, 0.082, 0.04, 10]} />
          <meshStandardMaterial color="#e9ecec" roughness={0.8} />
        </mesh>
        <mesh position={[0, 0.325, 0]} scale={[1, 0.45, 1]}>
          <sphereGeometry args={[0.125, 12, 8]} />
          <meshStandardMaterial color={IRON} roughness={0.6} metalness={0.4} />
        </mesh>
        <mesh position={[0, 0.07, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.13, 0.042, 6, 14]} />
          <meshStandardMaterial color={HEMP} roughness={1} />
        </mesh>
      </group>
    </group>
  );
}

/**
 * Lobster pots stacked to dry: two end to end and a third thrown on
 * top across the pair, each a slatted base under three bent hoops with
 * net over them, and their floats lying at the end of the row on their
 * lines. All the hoops are one draw, all the wood another, all the net
 * a third.
 *
 * The row runs ALONG the wall it stands against. The first stack was
 * two pots side by side across the strip: the one nearer the wall was
 * inside it, and behind its top from the game's camera, so a stack of
 * three showed as one. Along the wall all three are seen, the top one
 * askew over the gap between the other two.
 */
export function Creels({ seed = 0 }: { seed?: number }) {
  // Only a little off the wall's own line: the row is long, and its ends would swing into the wall.
  const turn = (jit(seed, 1) - 0.5) * 2 * CREEL_TURN;
  const { hoops, wood, nets } = useMemo(() => {
    const hoops: Placement[] = [];
    const wood: Placement[] = [];
    const nets: Placement[] = [];
    /** Each pot: x, y, z of its middle, and how it is turned. The third is thrown on, askew. */
    const pots: [number, number, number, number][] = [
      ...CREEL_ROW.map(([x, z, yaw]): [number, number, number, number] => [x, 0, z, yaw]),
      [CREEL_TOP[0], CREEL_TOP[1], CREEL_TOP[2], 0.42 + jit(seed, 2) * 0.24],
    ];
    pots.forEach(([px, py, pz, yaw], n) => {
      const cos = Math.cos(yaw);
      const sin = Math.sin(yaw);
      /** A spot `along` the pot's length, in the group's space. */
      const at = (along: number, y: number): [number, number, number] => [px + sin * along, py + y, pz + cos * along];
      wood.push({ position: at(0, 0.02), rotation: [0, yaw, 0], scale: [CREEL_SIZE[0], 0.035, CREEL_SIZE[1]], color: n === 1 ? '#7d6042' : '#8a6a48' });
      for (const a of [-0.27, 0, 0.27]) hoops.push({ position: at(a, 0.03), rotation: [0, yaw, 0], scale: 1, color: '#6f5236' });
      for (const lean of [-0.7, 0, 0.7]) {
        const lx = Math.sin(lean) * 0.205;
        wood.push({
          position: [px + cos * lx, py + 0.03 + Math.cos(lean) * 0.205, pz - sin * lx],
          rotation: [0, yaw, 0],
          scale: [0.03, 0.022, 0.62],
          color: '#7d6042',
        });
      }
      nets.push({ position: at(0, 0.03), rotation: [-Math.PI / 2, yaw, 0], order: 'YXZ', scale: 1 });
    });
    return { hoops, wood, nets };
  }, [seed]);
  return (
    <group rotation={[0, turn, 0]}>
      <Instanced items={hoops}>
        <torusGeometry args={[0.205, 0.02, 5, 12, Math.PI]} />
        <meshStandardMaterial color="#ffffff" roughness={0.9} />
      </Instanced>
      <Instanced items={wood}>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial color="#ffffff" roughness={0.9} />
      </Instanced>
      <Instanced items={nets}>
        <cylinderGeometry args={[0.195, 0.195, 0.58, 10, 1, true, -Math.PI / 2, Math.PI]} />
        <meshStandardMaterial color="#3f5f5a" roughness={1} transparent opacity={0.5} side={THREE.DoubleSide} depthWrite={false} />
      </Instanced>
      {/* Two floats on their lines, off the near end of the row: one brick, one the white of the walls. */}
      {([
        [0.07, 0.85, BRICK],
        [-0.08, 1.02, '#e9ecec'],
      ] as const).map(([x, z, color], i) => (
        <group key={i} position={[x, 0, z]} rotation={[0, 0.5 + i * 1.3, 0]}>
          <mesh position={[0, 0.07, 0]} scale={[1, 0.85, 1.35]}>
            <sphereGeometry args={[0.08, 10, 8]} />
            <meshStandardMaterial color={color} roughness={0.6} />
          </mesh>
          <mesh position={[0, 0.07, 0.12]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.014, 0.014, 0.1, 5]} />
            <meshStandardMaterial color={IRON} roughness={0.7} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

/**
 * A buoy riding the swell: a broad float with a white rubbing band, a
 * plated pillar tapering up from it, a lamp on top under an iron hood.
 * It rocks and bobs on the scenery clock, slowly, each one to its own
 * time. The foam round it is the sea's.
 *
 * The pillar is solid on purpose. The first one was a cage of four thin
 * legs, as a real lattice buoy has, and at the dozen pixels a buoy gets
 * out beyond the jail it was a drum with drumsticks standing in it.
 */
export function Buoy({ color = BRICK, seed = 0 }: { color?: string; seed?: number }) {
  const body = useRef<THREE.Group | null>(null);
  const tick = useMemo(
    () => (t: number) => {
      const g = body.current;
      if (!g) return;
      const ph = jit(seed, 1) * 6.283;
      g.position.y = -0.05 + 0.035 * Math.sin(t * 0.9 + ph);
      g.rotation.set(0.16 * Math.sin(t * 0.7 + ph), 0, 0.13 * Math.sin(t * 0.55 + ph * 1.7));
    },
    [seed],
  );
  useSceneryTick(tick);
  useLayoutEffect(() => tick(0), [tick]);
  return (
    <group ref={body}>
      <mesh position={[0, 0.03, 0]}>
        <cylinderGeometry args={[0.3, 0.24, 0.22, 14]} />
        <meshStandardMaterial color={color} roughness={0.7} />
      </mesh>
      <mesh position={[0, 0.155, 0]}>
        <cylinderGeometry args={[0.27, 0.305, 0.04, 14]} />
        <meshStandardMaterial color="#e9ecec" roughness={0.8} />
      </mesh>
      {/* The pillar: eight plates, the top third painted white. */}
      <mesh position={[0, 0.33, 0]}>
        <cylinderGeometry args={[0.115, 0.165, 0.32, 8]} />
        <meshStandardMaterial color={color} roughness={0.7} flatShading />
      </mesh>
      <mesh position={[0, 0.555, 0]}>
        <cylinderGeometry args={[0.092, 0.115, 0.13, 8]} />
        <meshStandardMaterial color="#e9ecec" roughness={0.8} flatShading />
      </mesh>
      <mesh position={[0, 0.635, 0]}>
        <cylinderGeometry args={[0.12, 0.12, 0.03, 10]} />
        <meshStandardMaterial color={IRON} roughness={0.6} />
      </mesh>
      <mesh position={[0, 0.71, 0]}>
        <sphereGeometry args={[0.075, 10, 8]} />
        <meshBasicMaterial color="#ffe6a0" />
      </mesh>
      <mesh position={[0, 0.8, 0]}>
        <coneGeometry args={[0.06, 0.06, 8]} />
        <meshStandardMaterial color={IRON} roughness={0.6} />
      </mesh>
    </group>
  );
}

/**
 * A tuft of marram grass: a dozen thin blades leaning away from the
 * wind, which comes off the sea beyond the far wall. The tuft stirs a
 * little, slowly.
 */
export function SeaGrass({ seed = 0 }: { seed?: number }) {
  const tuft = useRef<THREE.Group | null>(null);
  const blades = useMemo(() => {
    const out: Placement[] = [];
    const n = 13;
    for (let i = 0; i < n; i++) {
      const a = jit(seed + i, 1) * Math.PI * 2;
      const r = 0.03 + jit(seed + i, 2) * 0.15;
      const h = 0.34 + jit(seed + i, 3) * 0.4;
      // Splayed out from the middle, and all of it bent downwind (+z).
      const lean = 0.15 + jit(seed + i, 4) * 0.4;
      out.push({
        position: [Math.cos(a) * r, h * 0.47, Math.sin(a) * r + 0.06],
        rotation: [0.38 + Math.sin(a) * lean, 0, -Math.cos(a) * lean],
        scale: [1, h, 1],
        color: jit(seed + i, 5) > 0.45 ? '#aeb07c' : '#8c9a68',
      });
    }
    return out;
  }, [seed]);
  const tick = useMemo(
    () => (t: number) => {
      const g = tuft.current;
      if (g) g.rotation.set(0.07 * Math.sin(t * 1.1 + seed), 0, 0.04 * Math.sin(t * 0.8 + seed * 2));
    },
    [seed],
  );
  useSceneryTick(tick);
  useLayoutEffect(() => tick(0), [tick]);
  return (
    <group ref={tuft}>
      <Instanced items={blades}>
        <coneGeometry args={[0.026, 1, 4]} />
        <meshStandardMaterial color="#ffffff" roughness={1} />
      </Instanced>
      <mesh position={[0, 0.03, 0.02]} scale={[1, 0.3, 1]}>
        <sphereGeometry args={[0.17, 8, 5]} />
        <meshStandardMaterial color="#7f8a60" roughness={1} />
      </mesh>
    </group>
  );
}

/**
 * Rocks: one big angular block with a smaller one or two against it,
 * a pale tide line of barnacles on the big one and a blot of yellow
 * lichen on its top. In the sea, the water breaks round them.
 */
export function SeaRock({ color = '#646b71', seed = 0 }: { color?: string; seed?: number }) {
  const turn = jit(seed, 1) * Math.PI * 2;
  const tilt = (jit(seed, 2) - 0.5) * 0.5;
  return (
    <group rotation={[0, turn, 0]}>
      <mesh position={[0, 0.12, 0]} rotation={[tilt, 0.4, 0.3]} scale={[0.4, 0.3, 0.33]}>
        <dodecahedronGeometry args={[1, 0]} />
        <meshStandardMaterial color={color} roughness={0.95} flatShading />
      </mesh>
      <mesh position={[0.34, 0.05, 0.16]} rotation={[0.9, 1.3, tilt]} scale={[0.2, 0.15, 0.17]}>
        <dodecahedronGeometry args={[1, 0]} />
        <meshStandardMaterial color="#545a60" roughness={0.95} flatShading />
      </mesh>
      {jit(seed, 3) > 0.4 && (
        <mesh position={[-0.28, 0.03, -0.26]} rotation={[0.3, 2.1, 0.8]} scale={[0.15, 0.1, 0.12]}>
          <icosahedronGeometry args={[1, 0]} />
          <meshStandardMaterial color="#727980" roughness={0.95} flatShading />
        </mesh>
      )}
      <mesh position={[0.02, 0.385, -0.02]} rotation={[-Math.PI / 2 + tilt * 0.6, 0, 0]} scale={[1.3, 0.9, 1]}>
        <circleGeometry args={[0.1, 7]} />
        <meshStandardMaterial color="#b9b57a" roughness={1} />
      </mesh>
    </group>
  );
}

/**
 * The retreat's shelter: the lifeboat shed, small, on each post. White
 * boards under a navy roof with its ridge across the board, and a life
 * ring hung on the slope that faces the player. Low and under a pace
 * across, so it is a roof seen from above and not an umbrella.
 */
export function LifeboatShelter({ theme }: { theme: ArenaTheme }) {
  const navy = theme.retreat.canopy;
  const pitch = 0.5;
  return (
    <group position={[0, 1.36, 0]}>
      <mesh position={[0, 0.1, 0]}>
        <boxGeometry args={[0.62, 0.2, 0.46]} />
        <meshStandardMaterial color="#e9ecec" roughness={0.9} />
      </mesh>
      {/* The doors, on the gable toward the pads, and the slip rail under them. */}
      <mesh position={[0, 0.09, 0.235]}>
        <boxGeometry args={[0.3, 0.17, 0.012]} />
        <meshStandardMaterial color={BRICK} roughness={0.8} />
      </mesh>
      {[-1, 1].map((side) => (
        <mesh key={side} position={[0, 0.27, side * 0.15]} rotation={[side * pitch, 0, 0]}>
          <boxGeometry args={[0.76, 0.035, 0.4]} />
          <meshStandardMaterial color={navy} roughness={0.6} />
        </mesh>
      ))}
      <mesh position={[0, 0.355, 0]}>
        <boxGeometry args={[0.8, 0.035, 0.06]} />
        <meshStandardMaterial color="#e9ecec" roughness={0.8} />
      </mesh>
      {/* The life ring: white, with four brick bands. */}
      <group position={[0, 0.295, 0.2]} rotation={[pitch - Math.PI / 2, 0, 0]}>
        <mesh>
          <torusGeometry args={[0.11, 0.038, 7, 18]} />
          <meshStandardMaterial color="#f4f5f2" roughness={0.7} />
        </mesh>
        {[0, 1, 2, 3].map((k) => (
          <mesh key={k} rotation={[0, 0, (k * Math.PI) / 2 + 0.5]}>
            <torusGeometry args={[0.11, 0.041, 7, 5, 0.42]} />
            <meshStandardMaterial color={BRICK} roughness={0.7} />
          </mesh>
        ))}
      </group>
    </group>
  );
}
