import React from 'react';
import * as THREE from 'three';
import { ball, box, cone, cyl, fuse, hoop, rod, useBuilt } from './fairKit';
import type { Part, V3 } from './fairKit';
import type { ArenaTheme } from './themeData';
import { disc, Fused, jit, on, PI, RUNS, tone, useLeft, WH, wallThickness, yawOf } from './eventKit';

/*
  The Observatory's own pieces (an EVENT battlefield, built 24 Dec 2026: a
  cup prize, never sold). The inside of a stargazers' dome at night.

  The walls are dark blue panels with a brass rail along the top and a
  round window every so often, a pale blue disc in a brass ring. The far
  corners are a brass telescope on a pier on the left and a brass
  armillary sphere, rings round a golden ball, on the right. The retreat's
  posts carry a brass compass and a magnifying glass, seen from above.
  What stands about it: a small telescope on a tripod, a globe of the
  night sky on a stand, a case of lenses and a library ladder. The life
  (observatoryLife.tsx) is shooting stars across the far side and a few
  stars that twinkle.

  Brass, navy and pale blue. Nothing has a number or a letter on it; the
  globe has only lines. None of the colors is near a face color of the dice.
*/

export const BRASS = '#d9b060';
export const BRASS_DEEP = '#9c7a34';
export const NAVY = '#27325c';
export const NAVY_DEEP = '#182244';
export const PALE = '#9fc0f0';
export const STAR = '#fff0b8';
export const WOOD = '#7a5434';

/* ── the walls ────────────────────────────────────────────────────── */

/** A brass rail along the top of the walls with a round window set in a dark panel every so often. */
export function wallParts(): Part[] {
  const parts: Part[] = [];
  const T = wallThickness;
  for (const run of RUNS) {
    const yaw = yawOf(run);
    const from = run.long ? T : 0;
    const to = run.len - from;
    const L = to - from;
    parts.push({ g: box(L, 0.05, T), p: on(run, (from + to) / 2, 0, WH + 0.025), r: [0, yaw, 0], c: NAVY_DEEP });
    parts.push({ g: box(L, 0.05, T * 0.28), p: on(run, (from + to) / 2, T * 0.34, WH + 0.075), r: [0, yaw, 0], c: BRASS });
    parts.push({ g: box(L, 0.05, T * 0.28), p: on(run, (from + to) / 2, -T * 0.34, WH + 0.075), r: [0, yaw, 0], c: BRASS });
    const count = Math.max(2, Math.round(L / 0.62));
    const step = L / count;
    for (let k = 0; k < count; k++) {
      const seed = run.id * 47 + k;
      const at = from + (k + 0.5) * step;
      // The window: a brass ring lying flat, a pale disc in it, a bolt in the middle.
      parts.push({ g: hoop(0.17, 0.022, 14, 5), p: on(run, at, 0, WH + 0.06), r: [PI / 2, 0, 0], c: BRASS });
      parts.push(disc(0.155, tone(PALE, seed, 0.06), on(run, at, 0, WH + 0.055), 14));
      parts.push({ g: cyl(0.025, 0.025, 0.03, 8), p: on(run, at, 0, WH + 0.065), c: BRASS_DEEP });
      // Tiny studs between the windows.
      if (k < count - 1) parts.push({ g: ball(0.018, 6, 4), p: on(run, at + step / 2, 0, WH + 0.065), c: BRASS_DEEP });
    }
  }
  return parts;
}

export function ObservatoryWalls() {
  const geo = useBuilt(() => fuse(wallParts()));
  return <Fused geo={geo} rough={0.45} metal={0.3} />;
}

/* ── the far corners ──────────────────────────────────────────────── */

/** The corner post under each far corner's piece: a navy case with brass bands. Its top is at WH + 0.07. */
function pier(): Part[] {
  return [
    { g: box(0.62, WH, 0.62), p: [0, WH / 2, 0], c: NAVY },
    { g: box(0.64, 0.05, 0.64), p: [0, 0.12, 0], c: BRASS },
    { g: box(0.64, 0.05, 0.64), p: [0, WH - 0.12, 0], c: BRASS },
    { g: box(0.7, 0.07, 0.7), p: [0, WH + 0.035, 0], c: BRASS_DEEP },
  ];
}

/** A brass telescope: a thick tube in three sections tilted up over the board, an eyepiece, a finder on top, a mount. */
export function telescopeParts(): Part[] {
  const base = WH + 0.07;
  const parts: Part[] = [...pier()];
  parts.push({ g: cyl(0.04, 0.06, 0.32, 8), p: [0, base + 0.16, 0], c: BRASS_DEEP });
  parts.push({ g: ball(0.07, 8, 6), p: [0, base + 0.34, 0], c: BRASS });
  const tilt = -0.95;
  const at = (s: number): V3 => [0, base + 0.36 + Math.cos(tilt) * s * 0 + Math.sin(-tilt) * s, Math.cos(-tilt) * s * 0.9];
  const sections: [number, number, number, string][] = [
    [0.0, 0.3, 0.085, BRASS],
    [0.28, 0.3, 0.1, BRASS_DEEP],
    [0.54, 0.34, 0.115, BRASS],
  ];
  for (const [s, len, r, c] of sections) {
    const q = at(s + len / 2 - 0.05);
    parts.push({ g: cyl(r, r, len, 12), p: [q[0], q[1], q[2]], r: [PI / 2 + tilt, 0, 0], c });
  }
  const lens = at(0.9);
  parts.push({ g: cyl(0.12, 0.12, 0.03, 14), p: lens, r: [PI / 2 + tilt, 0, 0], c: BRASS_DEEP });
  parts.push({ g: cyl(0.095, 0.095, 0.034, 14), p: [lens[0], lens[1], lens[2]], r: [PI / 2 + tilt, 0, 0], c: PALE });
  const eye = at(-0.18);
  parts.push({ g: cyl(0.03, 0.04, 0.1, 8), p: eye, r: [PI / 2 + tilt, 0, 0], c: NAVY_DEEP });
  const finder = at(0.38);
  parts.push({ g: cyl(0.025, 0.025, 0.3, 8), p: [finder[0], finder[1] + 0.13, finder[2]], r: [PI / 2 + tilt, 0, 0], c: BRASS_DEEP });
  return parts;
}

/** An armillary sphere: three brass rings at different tilts round a golden ball, on a foot. */
export function armillaryParts(): Part[] {
  const base = WH + 0.07;
  const parts: Part[] = [...pier()];
  parts.push({ g: cyl(0.04, 0.07, 0.3, 8), p: [0, base + 0.15, 0], c: BRASS_DEEP });
  const cy = base + 0.52;
  parts.push({ g: ball(0.07, 10, 8), p: [0, cy, 0], c: STAR });
  parts.push({ g: hoop(0.24, 0.017, 24, 5), p: [0, cy, 0], r: [PI / 2, 0, 0], c: BRASS });
  parts.push({ g: hoop(0.24, 0.017, 24, 5), p: [0, cy, 0], r: [0, 0, 0], c: BRASS });
  parts.push({ g: hoop(0.24, 0.017, 24, 5), p: [0, cy, 0], r: [0, PI / 2, 0.4], c: BRASS_DEEP });
  parts.push({ g: hoop(0.17, 0.014, 20, 5), p: [0, cy, 0], r: [PI / 2 + 0.4, 0, 0.3], c: BRASS });
  parts.push(rod([0, cy - 0.28, 0], [0, cy + 0.28, 0], 0.012, BRASS_DEEP, 0.012, 6));
  return parts;
}

export function ObservatoryCorner({ theme }: { theme: ArenaTheme }) {
  const [ref, left] = useLeft();
  void theme;
  return <group ref={ref}>{left !== null && (left ? <Telescope /> : <Armillary />)}</group>;
}

function Telescope() {
  const geo = useBuilt(() => fuse(telescopeParts()));
  return <Fused geo={geo} rough={0.4} metal={0.5} />;
}

function Armillary() {
  const geo = useBuilt(() => fuse(armillaryParts()));
  return <Fused geo={geo} rough={0.35} metal={0.55} />;
}

/* ── what is on the retreat's posts ───────────────────────────────── */

const SHELF_IN = 0.2;
const SHELF_FORE = 0.3;

/** A brass compass seen from above: the case, a pale face, a ring of ticks, a red and a white needle. */
export function compassTrayParts(): Part[] {
  const parts: Part[] = [
    { g: cyl(0.27, 0.27, 0.026, 20), p: [0, 0.013, 0], c: NAVY },
    { g: cyl(0.2, 0.2, 0.05, 20), p: [0, 0.05, 0], c: BRASS },
    disc(0.17, '#eef2fa', [0, 0.078, 0], 20),
    { g: hoop(0.15, 0.008, 20, 3), p: [0, 0.082, 0], r: [PI / 2, 0, 0], c: BRASS_DEEP },
    { g: box(0.03, 0.012, 0.26), p: [0, 0.088, -0.05], r: [0, 0.5, 0], c: '#c44a4a' },
    { g: box(0.03, 0.012, 0.22), p: [0, 0.088, 0.05], r: [0, 0.5, 0], c: '#dfe4f0' },
    { g: cyl(0.02, 0.02, 0.016, 8), p: [0, 0.092, 0], c: BRASS_DEEP },
  ];
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * PI * 2;
    parts.push({ g: box(0.012, 0.01, i % 3 === 0 ? 0.05 : 0.03), p: [Math.cos(a) * 0.135, 0.084, Math.sin(a) * 0.135], r: [0, -a + PI / 2, 0], c: BRASS_DEEP });
  }
  return parts;
}

/** A magnifying glass lying on its mat, seen from above: the brass rim, the pale lens, a wooden handle. */
export function glassTrayParts(): Part[] {
  return [
    { g: cyl(0.27, 0.27, 0.026, 20), p: [0, 0.013, 0], c: NAVY },
    { g: hoop(0.115, 0.022, 18, 5), p: [0.09, 0.08, 0], r: [PI / 2, 0, 0], c: BRASS },
    disc(0.105, '#d6e6fb', [0.09, 0.075, 0], 18),
    { g: cyl(0.025, 0.03, 0.2, 8), p: [-0.13, 0.075, 0], r: [0, 0, PI / 2], c: WOOD },
    { g: box(0.05, 0.03, 0.03), p: [-0.02, 0.075, 0], c: BRASS_DEEP },
  ];
}

export function ObservatoryShelter({ theme }: { theme: ArenaTheme }) {
  const [ref, left] = useLeft();
  return <group ref={ref}>{left !== null && <PostPiece left={left} post={theme.retreat.post} />}</group>;
}

function PostPiece({ left, post }: { left: boolean; post: string }) {
  const dx = left ? SHELF_IN : -SHELF_IN;
  const geo = useBuilt(() => {
    const piece = fuse(left ? compassTrayParts() : glassTrayParts());
    piece.scale(0.9, 0.9, 0.9);
    piece.translate(dx, 1.3, SHELF_FORE);
    return fuse([
      { g: piece },
      rod([0, 1.18, 0], [dx, 1.3, SHELF_FORE], 0.03, BRASS_DEEP, 0.03, 6),
      { g: cyl(0.085, 0.085, 0.03, 12), p: [0, 1.415, 0], c: BRASS_DEEP },
      { g: cyl(0.05, 0.05, 0.02, 10), p: [0, 1.44, 0], c: post },
    ]);
  }, [left, post]);
  return <Fused geo={geo} rough={0.4} metal={0.45} />;
}

/* ── what stands about it ─────────────────────────────────────────── */

/** A small telescope on a tripod, tipped up: three legs, a cradle, a brass tube with a pale lens at the top. */
export function telescopeStandParts(seed: number): Part[] {
  void seed;
  const parts: Part[] = [];
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * PI * 2 + 0.5;
    parts.push({ g: cyl(0.014, 0.018, 0.55, 6), p: [Math.cos(a) * 0.11, 0.26, Math.sin(a) * 0.11], r: [Math.sin(a) * 0.4, 0, -Math.cos(a) * 0.4], c: WOOD });
  }
  parts.push({ g: ball(0.05, 8, 6), p: [0, 0.54, 0], c: BRASS_DEEP });
  parts.push({ g: cyl(0.055, 0.07, 0.6, 10), p: [0.05, 0.72, 0.08], r: [0.6, 0, -0.2], c: BRASS });
  parts.push({ g: cyl(0.075, 0.075, 0.03, 12), p: [0.1, 0.94, 0.26], r: [0.6, 0, -0.2], c: BRASS_DEEP });
  parts.push({ g: cyl(0.06, 0.06, 0.034, 12), p: [0.1, 0.94, 0.265], r: [0.6, 0, -0.2], c: PALE });
  return parts;
}
export function TelescopeStand({ seed }: { seed: number }) {
  const geo = useBuilt(() => fuse(telescopeStandParts(seed)), [seed]);
  return <Fused geo={geo} rough={0.4} metal={0.4} />;
}

/** A globe of the night sky on a brass ring stand: a dark blue ball with gold lines of latitude and longitude and a few gold stars. */
export function globeStandParts(): Part[] {
  const cy = 0.5;
  const parts: Part[] = [
    { g: cyl(0.16, 0.2, 0.04, 14), p: [0, 0.02, 0], c: WOOD },
    { g: cyl(0.02, 0.025, 0.3, 6), p: [0, 0.19, 0], c: BRASS_DEEP },
    { g: ball(0.24, 16, 12), p: [0, cy, 0], c: '#1d2c63' },
    { g: hoop(0.285, 0.016, 24, 5), p: [0, cy, 0], r: [0, PI / 2, 0], c: BRASS },
    { g: hoop(0.245, 0.01, 22, 4), p: [0, cy, 0], r: [PI / 2, 0, 0], c: BRASS_DEEP },
    { g: hoop(0.21, 0.01, 22, 4), p: [0, cy + 0.12, 0], r: [PI / 2, 0, 0], c: BRASS_DEEP },
    { g: hoop(0.21, 0.01, 22, 4), p: [0, cy - 0.12, 0], r: [PI / 2, 0, 0], c: BRASS_DEEP },
  ];
  for (let i = 0; i < 7; i++) {
    const a = i * 2.4;
    const el = ((i * 37) % 7) / 7 * 1.6 - 0.6;
    parts.push({ g: ball(0.014, 5, 4), p: [Math.cos(a) * Math.cos(el) * 0.245, cy + Math.sin(el) * 0.245, Math.sin(a) * Math.cos(el) * 0.245], c: STAR });
  }
  return parts;
}
export function GlobeStand() {
  const geo = useBuilt(() => fuse(globeStandParts()));
  return <Fused geo={geo} rough={0.35} metal={0.4} />;
}

/** An open case of lenses: a wooden case with a brass clasp, three round lenses in velvet slots, one lens lying beside. */
export function lensCaseParts(seed: number): Part[] {
  void seed;
  const parts: Part[] = [
    { g: box(0.56, 0.14, 0.38), p: [0, 0.07, 0], c: WOOD },
    { g: box(0.5, 0.03, 0.32), p: [0, 0.145, 0], c: '#2c3a78' },
    { g: box(0.58, 0.04, 0.4), p: [0, 0.0, 0], c: BRASS_DEEP },
    { g: box(0.56, 0.2, 0.03), p: [0, 0.24, -0.2], r: [-0.25, 0, 0], c: WOOD },
    { g: box(0.06, 0.05, 0.02), p: [0, 0.1, 0.195], c: BRASS },
  ];
  for (let i = 0; i < 3; i++) {
    parts.push({ g: hoop(0.07, 0.012, 14, 4), p: [-0.15 + i * 0.15, 0.17, -0.02], r: [PI / 2, 0, 0], c: BRASS });
    parts.push(disc(0.065, '#cfe0fa', [-0.15 + i * 0.15, 0.162, -0.02], 14));
  }
  return parts;
}
export function LensCase({ seed }: { seed: number }) {
  const geo = useBuilt(() => fuse(lensCaseParts(seed)), [seed]);
  return <Fused geo={geo} rough={0.5} metal={0.2} />;
}

/** A library ladder: two rails, six rungs and a brass foot at each rail. */
export function stepLadderParts(): Part[] {
  const parts: Part[] = [];
  for (const s of [-1, 1]) {
    parts.push({ g: box(0.035, 0.85, 0.035), p: [s * 0.15, 0.42, -0.05], r: [0.28, 0, 0], c: WOOD });
    parts.push({ g: box(0.045, 0.03, 0.06), p: [s * 0.15, 0.015, 0.18], c: BRASS_DEEP });
  }
  for (let i = 0; i < 6; i++) {
    const y = 0.1 + i * 0.13;
    parts.push({ g: box(0.3, 0.022, 0.05), p: [0, y, 0.15 - y * 0.27], c: tone(WOOD, i, 0.06) });
  }
  return parts;
}
export function StepLadder() {
  const geo = useBuilt(() => fuse(stepLadderParts()));
  return <Fused geo={geo} rough={0.7} metal={0.1} />;
}

export type { V3 };
void cone;
void jit;
