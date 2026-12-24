import React from 'react';
import * as THREE from 'three';
import { ball, box, cone, cyl, fuse, hoop, rod, useBuilt } from './fairKit';
import type { Part, V3 } from './fairKit';
import type { ArenaTheme } from './themeData';
import { disc, Fused, jit, on, PI, RUNS, tone, useLeft, WH, wallThickness, yawOf } from './eventKit';

/*
  The Disco Hall's own pieces (an EVENT battlefield, built 24 Dec 2026: a
  cup prize, never sold). A dance hall seen from above, at night.

  The walls are strips of colored light panels, pink, cyan, yellow, green
  and violet in turn, in a dark frame. The far corners are a tower of two
  speakers on the left and a mirror ball on a stand on the right. The
  retreat's posts carry a record on a felt mat and a microphone lying
  on one. What stands about it: a speaker cabinet, a light on a stand, an
  amp rack with its row of lights and a disco ball on a pole. The life
  (discohallLife.tsx) is a row of equaliser bars pulsing along the near
  edge and lights chasing round the outside.

  Everything is round or boxy and bright against dark. Nothing has a
  number or a letter on it. The colors are saturated light colors: none
  is near a face color of the dice, which are read against the dark floor.
*/

export const PINK = '#ff4fb0';
export const CYAN = '#34d3ff';
export const YELLOW = '#ffd23c';
export const LIME = '#7dff7a';
export const VIOLET = '#a46bff';
export const LIGHTS = [PINK, CYAN, YELLOW, LIME, VIOLET] as const;
export const BLACK = '#1d1830';
export const BLACK_SOFT = '#2c2546';
export const SILVER = '#cfd4e4';

/* ── the walls ────────────────────────────────────────────────────── */

/** Light panels along the top of the walls, end to end, a dark frame under them and a thin bar of light along the inside. */
export function wallParts(): Part[] {
  const parts: Part[] = [];
  const T = wallThickness;
  for (const run of RUNS) {
    const yaw = yawOf(run);
    const from = run.long ? T : 0;
    const to = run.len - from;
    const L = to - from;
    const count = Math.max(2, Math.round(L / 0.55));
    const step = L / count;
    parts.push({ g: box(L, 0.05, T), p: on(run, (from + to) / 2, 0, WH + 0.025), r: [0, yaw, 0], c: BLACK });
    for (let k = 0; k < count; k++) {
      const seed = run.id * 53 + k;
      const hue = LIGHTS[(k + run.id) % LIGHTS.length];
      parts.push({ g: box(step * 0.86, 0.07, T * 0.78), p: on(run, from + (k + 0.5) * step, 0, WH + 0.085), r: [0, yaw, 0], c: tone(hue, seed, 0.05) });
      // A paler core to each panel, as a lit one has.
      parts.push({ g: box(step * 0.6, 0.02, T * 0.5), p: on(run, from + (k + 0.5) * step, 0, WH + 0.125), r: [0, yaw, 0], c: tone('#ffffff', seed + 3, 0.04) });
    }
  }
  return parts;
}

export function HallWalls() {
  const geo = useBuilt(() => fuse(wallParts()));
  return <Fused geo={geo} rough={0.5} metal={0.1} />;
}

/* ── the far corners ──────────────────────────────────────────────── */

/** The corner post under each far corner's piece: a dark case, banded with a light. Its top is at WH + 0.07. */
function pier(hue: string): Part[] {
  return [
    { g: box(0.62, WH, 0.62), p: [0, WH / 2, 0], c: BLACK_SOFT },
    { g: box(0.64, 0.05, 0.64), p: [0, 0.12, 0], c: hue },
    { g: box(0.64, 0.05, 0.64), p: [0, WH - 0.12, 0], c: hue },
    { g: box(0.7, 0.07, 0.7), p: [0, WH + 0.035, 0], c: BLACK },
  ];
}

/** One speaker: a dark cabinet with a big cone, a small tweeter above it, a rim of silver. Faces +z. */
function speakerParts(w: number, h: number, d: number, y: number, hue: string): Part[] {
  const r = Math.min(w, h) * 0.32;
  return [
    { g: box(w, h, d), p: [0, y + h / 2, 0], c: BLACK },
    { g: cyl(r + 0.02, r + 0.02, 0.03, 18), p: [0, y + h * 0.4, d / 2 + 0.005], r: [PI / 2, 0, 0], c: SILVER },
    { g: cyl(r, r * 0.5, 0.06, 18), p: [0, y + h * 0.4, d / 2 + 0.03], r: [PI / 2, 0, 0], c: '#3a3358' },
    { g: ball(r * 0.28, 8, 6), p: [0, y + h * 0.4, d / 2 + 0.06], c: BLACK },
    { g: cyl(r * 0.3, r * 0.3, 0.025, 12), p: [0, y + h * 0.82, d / 2 + 0.005], r: [PI / 2, 0, 0], c: SILVER },
    { g: box(w * 0.9, 0.02, 0.02), p: [0, y + h - 0.01, d / 2 + 0.01], c: hue },
  ];
}

/** Two speakers stacked on the left far corner and a light on the top one. */
export function speakerTowerParts(): Part[] {
  const base = WH + 0.07;
  const parts: Part[] = [...pier(PINK)];
  parts.push(...speakerParts(0.52, 0.36, 0.38, base, PINK));
  parts.push(...speakerParts(0.44, 0.3, 0.34, base + 0.36, CYAN));
  parts.push({ g: ball(0.05, 8, 6), p: [0.14, base + 0.7, 0.0], c: YELLOW });
  parts.push({ g: ball(0.05, 8, 6), p: [-0.14, base + 0.7, 0.0], c: LIME });
  return parts;
}

/** A mirror ball on a stand: a thick post, a hook and a ball of silver facets. */
export function mirrorBallParts(): Part[] {
  const base = WH + 0.07;
  const parts: Part[] = [...pier(CYAN)];
  parts.push({ g: cyl(0.025, 0.03, 0.4, 8), p: [0, base + 0.2, 0], c: SILVER });
  parts.push({ g: cyl(0.13, 0.15, 0.03, 12), p: [0, base + 0.015, 0], c: BLACK });
  const facets = new THREE.IcosahedronGeometry(0.19, 1);
  parts.push({ g: facets, p: [0, base + 0.58, 0], c: '#dfe3f0' });
  parts.push({ g: new THREE.IcosahedronGeometry(0.195, 0), p: [0, base + 0.58, 0], r: [0.4, 0.3, 0], c: '#9fa6c4' });
  // A few facets lit in color, as a mirror ball throws.
  LIGHTS.forEach((c, i) => {
    const a = i * 1.26 + 0.4;
    parts.push({ g: box(0.05, 0.05, 0.012), p: [Math.cos(a) * 0.15, base + 0.58 + Math.sin(a * 1.7) * 0.1, Math.sin(a) * 0.15], r: [0, -a + PI / 2, 0], c });
  });
  return parts;
}

export function HallCorner({ theme }: { theme: ArenaTheme }) {
  const [ref, left] = useLeft();
  void theme;
  return <group ref={ref}>{left !== null && (left ? <SpeakerTower /> : <MirrorBall />)}</group>;
}

function SpeakerTower() {
  const geo = useBuilt(() => fuse(speakerTowerParts()));
  return <Fused geo={geo} rough={0.5} metal={0.2} />;
}

function MirrorBall() {
  const geo = useBuilt(() => fuse(mirrorBallParts()));
  return <Fused geo={geo} rough={0.2} metal={0.6} />;
}

/* ── what is on the retreat's posts ───────────────────────────────── */

const SHELF_IN = 0.2;
const SHELF_FORE = 0.3;

/** A record on a felt mat, seen from above: the black disc, fine grooves, a bright label with a spindle hole. */
export function recordTrayParts(): Part[] {
  const grooves = new THREE.RingGeometry(0.12, 0.22, 24, 1);
  grooves.rotateX(-PI / 2);
  return [
    { g: cyl(0.27, 0.27, 0.026, 20), p: [0, 0.013, 0], c: VIOLET },
    { g: cyl(0.23, 0.23, 0.024, 24), p: [0, 0.038, 0], c: '#14101f' },
    { g: grooves, p: [0, 0.052, 0], c: '#2d2748' },
    disc(0.085, PINK, [0, 0.053, 0], 18),
    disc(0.02, '#14101f', [0, 0.056, 0], 8),
  ];
}

/** A microphone lying on a felt mat, seen from above: the mesh head, a band, the handle and its button. */
export function micTrayParts(): Part[] {
  return [
    { g: cyl(0.27, 0.27, 0.026, 20), p: [0, 0.013, 0], c: CYAN },
    { g: ball(0.075, 12, 8), p: [0.14, 0.1, 0], c: '#bcc2d6' },
    { g: hoop(0.07, 0.012, 14, 4), p: [0.08, 0.1, 0], r: [0, PI / 2, 0], c: BLACK },
    { g: cyl(0.04, 0.032, 0.26, 10), p: [-0.05, 0.095, 0], r: [0, 0, PI / 2], c: BLACK_SOFT },
    { g: box(0.04, 0.015, 0.025), p: [-0.02, 0.14, 0], c: LIME },
  ];
}

export function HallShelter({ theme }: { theme: ArenaTheme }) {
  const [ref, left] = useLeft();
  return <group ref={ref}>{left !== null && <PostPiece left={left} post={theme.retreat.post} />}</group>;
}

function PostPiece({ left, post }: { left: boolean; post: string }) {
  const dx = left ? SHELF_IN : -SHELF_IN;
  const geo = useBuilt(() => {
    const piece = fuse(left ? recordTrayParts() : micTrayParts());
    piece.scale(0.9, 0.9, 0.9);
    piece.translate(dx, 1.3, SHELF_FORE);
    return fuse([
      { g: piece },
      rod([0, 1.18, 0], [dx, 1.3, SHELF_FORE], 0.03, '#3a3358', 0.03, 6),
      { g: cyl(0.085, 0.085, 0.03, 12), p: [0, 1.415, 0], c: '#3a3358' },
      { g: cyl(0.05, 0.05, 0.02, 10), p: [0, 1.44, 0], c: post },
    ]);
  }, [left, post]);
  return <Fused geo={geo} rough={0.6} metal={0.15} />;
}

/* ── what stands about it ─────────────────────────────────────────── */

/** A floor speaker: a tall dark cabinet with a big cone and a small one, a bar of light along its top. */
export function speakerBoxParts(seed: number): Part[] {
  const hue = LIGHTS[Math.floor(jit(seed, 2) * LIGHTS.length)];
  return [...speakerParts(0.46, 0.7, 0.36, 0, hue), { g: box(0.48, 0.03, 0.38), p: [0, 0.715, 0], c: tone(hue, seed, 0.1) }];
}
export function SpeakerBox({ seed }: { seed: number }) {
  const geo = useBuilt(() => fuse(speakerBoxParts(seed)), [seed]);
  return <Fused geo={geo} rough={0.55} metal={0.15} />;
}

/** A light on a stand: three legs, a pole and a lamp head tipped up, its lens a color. */
export function lightStandParts(seed: number): Part[] {
  const hue = LIGHTS[Math.floor(jit(seed, 4) * LIGHTS.length)];
  const parts: Part[] = [{ g: cyl(0.018, 0.018, 0.7, 6), p: [0, 0.35, 0], c: SILVER }];
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * PI * 2 + 0.4;
    parts.push({ g: cyl(0.012, 0.012, 0.34, 5), p: [Math.cos(a) * 0.1, 0.07, Math.sin(a) * 0.1], r: [Math.sin(a) * 0.6, 0, -Math.cos(a) * 0.6], c: BLACK });
  }
  parts.push({ g: cyl(0.1, 0.14, 0.2, 12), p: [0, 0.78, 0], r: [0.5, 0, 0], c: BLACK });
  parts.push({ g: cyl(0.12, 0.12, 0.02, 12), p: [0, 0.83, 0.07], r: [0.5, 0, 0], c: hue });
  return parts;
}
export function LightStand({ seed }: { seed: number }) {
  const geo = useBuilt(() => fuse(lightStandParts(seed)), [seed]);
  return <Fused geo={geo} rough={0.5} metal={0.3} />;
}

/** An amp rack: two dark units one on the other with knobs, a row of colored lights and a handle. */
export function ampRackParts(seed: number): Part[] {
  const parts: Part[] = [];
  for (let u = 0; u < 2; u++) {
    const y = u * 0.22;
    parts.push({ g: box(0.5, 0.2, 0.34), p: [0, y + 0.1, 0], c: u ? BLACK_SOFT : BLACK });
    parts.push({ g: box(0.44, 0.012, 0.03), p: [0, y + 0.17, 0.175], c: SILVER });
    for (let k = 0; k < 4; k++) parts.push({ g: cyl(0.025, 0.025, 0.03, 8), p: [-0.17 + k * 0.1, y + 0.08, 0.17], r: [PI / 2, 0, 0], c: SILVER });
    for (let k = 0; k < 5; k++) parts.push({ g: ball(0.012, 6, 4), p: [-0.16 + k * 0.08, y + 0.15, 0.178], c: LIGHTS[(k + u + seed) % LIGHTS.length] });
  }
  return parts;
}
export function AmpRack({ seed }: { seed: number }) {
  const geo = useBuilt(() => fuse(ampRackParts(seed)), [seed]);
  return <Fused geo={geo} rough={0.5} metal={0.2} />;
}

/** A small disco ball on a pole in a weighted foot. */
export function discoStandParts(): Part[] {
  return [
    { g: cyl(0.16, 0.18, 0.04, 14), p: [0, 0.02, 0], c: BLACK },
    { g: cyl(0.016, 0.016, 0.62, 6), p: [0, 0.33, 0], c: SILVER },
    { g: new THREE.IcosahedronGeometry(0.15, 1), p: [0, 0.74, 0], c: '#dfe3f0' },
    { g: box(0.04, 0.04, 0.012), p: [0.1, 0.78, 0.08], c: PINK },
    { g: box(0.04, 0.04, 0.012), p: [-0.08, 0.7, 0.1], c: CYAN },
  ];
}
export function DiscoStand() {
  const geo = useBuilt(() => fuse(discoStandParts()));
  return <Fused geo={geo} rough={0.2} metal={0.6} />;
}

export type { V3 };
void cone;
