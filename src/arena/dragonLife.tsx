import React, { useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useSceneryTick } from './sceneryClock';
import { cachedTexture } from './textureCache';
import { ARENA_THEMES } from './themeData';
import { ball, box, coin, cyl, fuse, GoldMaterial, goldMound, Part, useFused, V3 } from './dragonpeakBoard';
import { BIRDS, BREATH, EAR, eyeOpen, HEAD, HOARD, jit, SMOKE, SPINE, TAIL, TAIL_SWISH } from './dragonPlace';

/*
  The life of Dragon's Peak (Shield & Scale, built 13 Dec 2026): a big
  friendly green dragon asleep round the far end of the board, the smoke
  rings from its nose, the small birds that are not in the least afraid
  of it, and the glint on its gold.

  It is a storybook dragon and is drawn as one: round everywhere, a
  broad soft snout, rosy cheeks, eyes shut in a smile, two stubby horns,
  wings far too small for it, apricot knobs down its back and a soft
  spade on the end of its tail. No teeth, no fire. It lies with its chin
  on top of the left wall, its gold on the ground in front of its nose,
  its back behind the jail and its tail down the right strip
  (dragonPlace.ts has where, and why the head is on the wall).

  What moves, all of it slowly and all of it on the scene's one clock:
  the flanks swell and sink as it breathes, the head lifts a little with
  each breath, a smoke ring leaves its nose at the top of every breath
  and widens as it rises, the tail swishes from side to side, the eye on
  the board's side opens for a look and shuts again, an ear flicks, and
  the birds go round. The plan has the eye open when a die lands near;
  scenery is told nothing about the dice, so it is on a timer.

  A tick allocates nothing. Whatever a tick places is placed once before
  the first frame as well, because between rolls the board may not be
  drawn again for a long time.
*/

const GREEN = '#74b455';
const GREEN_DARK = '#4f9345';
const GREEN_LIGHT = '#9dd270';
const BELLY = '#f3e6a8';
const KNOB = '#f2a65a';
const KNOB_LIGHT = '#f8c486';
const HORN = '#f8efcc';
const CHEEK = '#f2a3a0';
const INK = '#2f3f30';

/* ── shapes ───────────────────────────────────────────────────────── */

/** `n` points along a smooth curve through `pts`, every number of each point carried along. */
function along(pts: readonly (readonly number[])[], n: number): number[][] {
  const out: number[][] = [];
  const last = pts.length - 1;
  for (let i = 0; i < n; i++) {
    const u = (i / (n - 1)) * last;
    const k = Math.min(last - 1, Math.floor(u));
    const f = u - k;
    const p0 = pts[Math.max(0, k - 1)];
    const p1 = pts[k];
    const p2 = pts[k + 1];
    const p3 = pts[Math.min(last, k + 2)];
    out.push(
      p1.map((_, c) => {
        const a = p0[c];
        const b = p1[c];
        const d = p2[c];
        const e = p3[c];
        return 0.5 * (2 * b + (d - a) * f + (2 * a - 5 * b + 4 * d - e) * f * f + (3 * b - a - 3 * d + e) * f * f * f);
      }),
    );
  }
  return out;
}

const RING = 14;
/** The angle of point `j` of a ring: it starts at the belly and goes round over the back. */
const ringAngle = (j: number) => (j / RING) * Math.PI * 2 - Math.PI / 2;
/** Scales round a ring, and the length of one along the body. */
const SCALE_ROUND = 12;
const SCALE_LONG = 0.24;

/**
 * The dragon's scales: one tile of two rows of round-ended scales, the
 * second row half a scale along, each scale paler at its middle and dark
 * along the edge that overlaps the next. Near white, because the green is
 * on the vertices and this only shades it. Without it the body was one
 * flat green from end to end, and the plain green slab behind the jail.
 */
function scaleTexture(): THREE.Texture {
  return cachedTexture('dragonpeak:scales', () => {
    const N = 64;
    const data = new Uint8Array(N * N * 4);
    for (let y = 0; y < N; y++) {
      for (let x = 0; x < N; x++) {
        // Two rows to the tile; in each row the scale is a round end pointing down the body (+v).
        const v = (y + 0.5) / N * 2;
        const row = Math.floor(v);
        const u = ((x + 0.5) / N + row * 0.5) % 1;
        const fx = (u - 0.5) * 2;
        const fy = v - row;
        // How far inside this scale's round end the point is; outside it, the scale above shows.
        const d = Math.hypot(fx, (fy - 0.25) / 0.75);
        const inside = d < 1 || fy < 0.25;
        let k = 1;
        if (inside) {
          k = 1.06 - 0.2 * Math.min(1, Math.max(0, d - 0.35) / 0.65);
          if (d > 0.84 && fy >= 0.25) k = 0.66;
        } else {
          k = 0.8;
        }
        const i = (y * N + x) * 4;
        data[i] = Math.round(Math.min(255, 235 * k));
        data[i + 1] = Math.round(Math.min(255, 240 * k));
        data[i + 2] = Math.round(Math.min(255, 225 * k));
        data[i + 3] = 255;
      }
    }
    const t = new THREE.DataTexture(data, N, N);
    t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
    t.magFilter = THREE.LinearFilter;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.generateMipmaps = true;
    t.needsUpdate = true;
    return t;
  });
}

/**
 * A body lying on the ground: rings of `RING` points round a line of
 * [x, z, half-height, half-width, lift], each ring across the line's own
 * direction, its lowest point `lift` off the ground (nothing, if left
 * out). Green on top with a darker band down the middle of the back,
 * freckled, cream underneath. The rings start and end at the belly, so
 * the seam in the scales (SCALES) is where nobody looks; the scales are
 * laid `SCALE_ROUND` to a ring and one every `SCALE_LONG` along.
 */
function lyingBody(line: number[][], freckle: number): THREE.BufferGeometry {
  const n = line.length;
  const pos = new Float32Array(n * (RING + 1) * 3);
  const col = new Float32Array(n * (RING + 1) * 3);
  const uv = new Float32Array(n * (RING + 1) * 2);
  let run = 0;
  const green = new THREE.Color(GREEN);
  const dark = new THREE.Color(GREEN_DARK);
  const light = new THREE.Color(GREEN_LIGHT);
  const belly = new THREE.Color(BELLY);
  const c = new THREE.Color();
  for (let i = 0; i < n; i++) {
    const [x, z, hh, w] = line[i];
    const lift = line[i][4] ?? 0;
    const a = line[Math.max(0, i - 1)];
    const b = line[Math.min(n - 1, i + 1)];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    if (i > 0) run += Math.hypot(x - line[i - 1][0], z - line[i - 1][1]);
    // Across the line, to its left as it runs.
    const nx = (b[1] - a[1]) / len;
    const nz = -(b[0] - a[0]) / len;
    for (let j = 0; j <= RING; j++) {
      const t = ringAngle(j);
      const across = Math.cos(t) * w;
      const up = Math.sin(t);
      const k = (i * (RING + 1) + j) * 3;
      pos[k] = x + nx * across;
      pos[k + 1] = lift + hh + up * hh;
      pos[k + 2] = z + nz * across;
      uv[(i * (RING + 1) + j) * 2] = (j / RING) * SCALE_ROUND;
      uv[(i * (RING + 1) + j) * 2 + 1] = run / SCALE_LONG;
      // The back: a darker band along the top, lighter on the shoulders of
      // the curve, freckles of the dark green scattered either side.
      c.copy(green);
      if (up > 0.86) c.lerp(dark, 0.6);
      else if (up > 0.3 && jit(i * 7.3 + (j % RING) * 3.1 + freckle, 1) > 0.8) c.lerp(dark, 0.7);
      else if (up > 0.1) c.lerp(light, (1 - up) * 0.3);
      if (up < -0.15) c.copy(belly);
      col[k] = c.r;
      col[k + 1] = c.g;
      col[k + 2] = c.b;
    }
  }
  const index: number[] = [];
  for (let i = 0; i < n - 1; i++) {
    for (let j = 0; j < RING; j++) {
      const a0 = i * (RING + 1) + j;
      const a1 = a0 + 1;
      const b0 = a0 + RING + 1;
      const b1 = a1 + RING + 1;
      index.push(a0, a1, b0, a1, b1, b0);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

/**
 * A plate for the dragon's back: a low four-sided point, half as long
 * again as it is wide and lying along the spine, so from above the row
 * of them is a ridge of diamonds. (They were square with a ball on top,
 * and from above were six orange pawns standing behind the six real
 * ones in the jail.)
 */
function knob(parts: Part[], x: number, y: number, z: number, size: number, yaw: number): void {
  parts.push({ g: new THREE.ConeGeometry(1, 1.1, 4), p: [x, y + size * 0.4, z], r: [0, yaw, 0], s: [size * 0.82, size, size * 1.5], c: KNOB });
  parts.push({ g: new THREE.ConeGeometry(1, 1.1, 4), p: [x, y + size * 0.62, z], r: [0, yaw, 0], s: [size * 0.36, size * 0.62, size * 0.7], c: KNOB_LIGHT });
}

/** A foot seen from above: a pad, three toes, a blunt cream claw on each. `yaw` is which way the toes point. */
function foot(parts: Part[], x: number, z: number, size: number, yaw: number): void {
  const fx = Math.sin(yaw);
  const fz = Math.cos(yaw);
  parts.push({ g: ball(1, 12, 8), p: [x, 0.12 * size, z], r: [0, yaw, 0], s: [0.2 * size, 0.13 * size, 0.24 * size], c: GREEN });
  for (let k = -1; k <= 1; k++) {
    const sx = x + fx * 0.22 * size + fz * k * 0.11 * size;
    const sz = z + fz * 0.22 * size - fx * k * 0.11 * size;
    parts.push({ g: ball(1, 9, 6), p: [sx, 0.08 * size, sz], r: [0, yaw, 0], s: [0.07 * size, 0.075 * size, 0.1 * size], c: GREEN_LIGHT });
    parts.push({ g: new THREE.ConeGeometry(0.035 * size, 0.1 * size, 7), p: [sx + fx * 0.1 * size, 0.06 * size, sz + fz * 0.1 * size], r: [Math.PI / 2, 0, -yaw], order: 'ZYX', c: HORN });
  }
}

/** A folded wing lying on the dragon's shoulder: four fingers fanned from a wrist, apricot skin between them, its edge scalloped. */
function wing(parts: Part[], root: V3, yaw: number, size: number, flip: number): void {
  const fingers = [-0.52, -0.16, 0.2, 0.56];
  const reach = [0.78, 1.0, 0.94, 0.7];
  const m = new THREE.Matrix4().compose(new THREE.Vector3(...root), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, yaw, 0)), new THREE.Vector3(size, size, size));
  // The skin: a fan of triangles from the wrist, its outer edge pulled in
  // between each pair of fingers. Wound so that its upper side faces the sky
  // on either shoulder.
  const pts: number[] = [];
  const tip = (a: number, r: number): [number, number, number] => [Math.sin(a) * r * flip, 0.04 - r * r * 0.1, Math.cos(a) * r];
  const tri = (p: [number, number, number], q: [number, number, number]) => {
    if (flip > 0) pts.push(0, 0.05, 0, ...p, ...q);
    else pts.push(0, 0.05, 0, ...q, ...p);
  };
  for (let i = 0; i < fingers.length - 1; i++) {
    const a0 = fingers[i];
    const a1 = fingers[i + 1];
    const mid = tip((a0 + a1) / 2, (reach[i] + reach[i + 1]) * 0.39);
    tri(tip(a0, reach[i]), mid);
    tri(mid, tip(a1, reach[i + 1]));
  }
  const skin = new THREE.BufferGeometry();
  skin.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pts), 3));
  skin.applyMatrix4(m);
  skin.computeVertexNormals();
  parts.push({ g: skin, c: KNOB_LIGHT });
  // The fingers, each a tapering rib from the wrist.
  fingers.forEach((a, i) => {
    const r = reach[i];
    const rib = cyl(0.014, 0.034, r, 6);
    rib.rotateX(Math.PI / 2);
    rib.translate(0, 0.055 - r * r * 0.05, r / 2);
    rib.rotateY(a * flip);
    rib.applyMatrix4(m);
    parts.push({ g: rib, c: GREEN_DARK });
  });
  const wrist = ball(0.07, 9, 6);
  wrist.translate(0, 0.06, 0);
  wrist.applyMatrix4(m);
  parts.push({ g: wrist, c: GREEN });
}

/* ── the dragon's body ────────────────────────────────────────────── */

const BODY_RINGS = 46;

/** The neck and back and the foreleg: what wears scales. */
function hideParts(): Part[] {
  const arm = along([[-3.16, -6.6, 0.22, 0.22], [-3.04, -5.95, 0.17, 0.18], [-3.02, -5.4, 0.14, 0.16]], 9);
  return [{ g: lyingBody(along(SPINE, BODY_RINGS), 0) }, { g: lyingBody(arm, 31) }];
}

/** The rest of the dragon that keeps still: the plates down its back, its feet and its wings. */
function bodyParts(): Part[] {
  const parts: Part[] = [];
  const line = along(SPINE, BODY_RINGS);
  // The knobs down the back: one every so far along it, bigger where the body is.
  let since = 0.2;
  for (let i = 1; i < line.length - 1; i++) {
    since += Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]);
    const [x, z, hh, w, lift] = line[i];
    const size = 0.09 + w * 0.24;
    if (since < size * 2.7) continue;
    since = 0;
    const yaw = Math.atan2(line[i + 1][0] - line[i - 1][0], line[i + 1][1] - line[i - 1][1]);
    knob(parts, x, lift + hh * 2 - 0.03, z, size, yaw);
  }
  // A foreleg stretched out beside its neck, the paw resting by the gold; a hind foot tucked in under the haunch.
  foot(parts, -3.02, -5.26, 1.15, 0.05);
  foot(parts, 3.1, -5.9, 1.2, -0.1);
  // The wings, one on each shoulder of the curve, far too small to fly with.
  wing(parts, [-3.42, 1.22, -6.5], 2.05, 1.55, 1);
  wing(parts, [3.42, 1.22, -6.5], -2.05, 1.55, -1);
  return parts;
}

/** The shoulder (side -1) or the haunch (side 1): the round of the body that fills a far corner, and swells as it breathes. */
function bulgeParts(side: number): Part[] {
  const parts: Part[] = [];
  // Scaled like the body it is part of: the same scales, about the same size.
  const round = ball(1, 18, 12);
  const uv = round.getAttribute('uv') as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 18, uv.getY(i) * 9);
  parts.push({ g: round, p: [0, 0.6, 0], s: [0.72, 0.64, 0.86], c: GREEN });
  // The darker band of the back goes over it, and freckles.
  for (let i = 0; i < 7; i++) {
    const a = jit(side * 5 + i, 1) * 6.28;
    const r = 0.2 + jit(side * 5 + i, 2) * 0.3;
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r * 1.2;
    const y = 0.6 + 0.64 * Math.sqrt(Math.max(0, 1 - (x / 0.72) ** 2 - (z / 0.86) ** 2));
    parts.push({ g: ball(1, 8, 5), p: [x, y - 0.012, z], s: [0.07 + jit(i, 3) * 0.04, 0.02, 0.07 + jit(i, 4) * 0.04], c: GREEN_DARK });
  }
  return parts;
}

/* ── the head ─────────────────────────────────────────────────────── */

/** Where the eyes are in the head's own space; the one on +x is the one that opens. */
const EYE_AT: V3 = [0.24, 0.45, 0.2];
const EYE_R = 0.14;

/** The head, drawn about the back of the skull with the snout along +z: everything but the lid that opens. */
function headParts(): Part[] {
  const parts: Part[] = [];
  // The lower jaw first, cream, a little wider than the snout so a rim of it shows all round: its smile.
  parts.push({ g: ball(1, 16, 10), p: [0, 0.1, 0.5], s: [0.345, 0.13, 0.47], c: BELLY });
  // The skull and the snout: two rounds run together, the snout broad and soft.
  parts.push({ g: ball(1, 20, 14), p: [0, 0.3, 0.06], s: [0.41, 0.3, 0.4], c: GREEN });
  parts.push({ g: ball(1, 18, 12), p: [0, 0.23, 0.52], s: [0.315, 0.22, 0.42], c: GREEN });
  parts.push({ g: ball(1, 14, 8), p: [0, 0.37, 0.56], s: [0.2, 0.09, 0.28], c: GREEN_LIGHT });
  // Nostrils: two bumps at the end of the snout, each with its dark hole on top.
  for (const sx of [-1, 1]) {
    parts.push({ g: ball(1, 10, 7), p: [sx * 0.125, 0.36, 0.83], s: [0.075, 0.06, 0.08], c: GREEN_LIGHT });
    parts.push({ g: ball(1, 8, 5), p: [sx * 0.125, 0.412, 0.845], s: [0.042, 0.016, 0.05], c: INK });
  }
  // Cheeks, rosy.
  for (const sx of [-1, 1]) parts.push({ g: ball(1, 10, 6), p: [sx * 0.295, 0.335, 0.45], r: [0, 0, -sx * 0.5], s: [0.1, 0.035, 0.09], c: CHEEK });
  // The eyes. Both have a ball under the lid; the left one's lid never lifts, and is part of the head.
  for (const sx of [-1, 1]) {
    parts.push({ g: ball(EYE_R, 14, 10), p: [sx * EYE_AT[0], EYE_AT[1], EYE_AT[2]], c: '#fffdf2' });
    // A brow over each, a soft ridge.
    parts.push({ g: ball(1, 10, 6), p: [sx * 0.25, 0.52, 0.0], r: [0, sx * 0.3, 0], s: [0.16, 0.07, 0.07], c: GREEN });
  }
  // The pupil of the eye that opens: big, and looking at the board.
  // A flat round of dark lying on the ball, not a ball of its own: it has to fit under the shut lid.
  const look = new THREE.Vector3(0.22, 0.78, 0.5).normalize();
  const tilt = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), look));
  parts.push({ g: ball(1, 14, 8), p: [EYE_AT[0] + look.x * 0.134, EYE_AT[1] + look.y * 0.134, EYE_AT[2] + look.z * 0.134], r: [tilt.x, tilt.y, tilt.z], s: [0.082, 0.02, 0.082], c: '#2a2420' });
  parts.push({ g: ball(1, 8, 6), p: [EYE_AT[0] + look.x * 0.139 - 0.03, EYE_AT[1] + look.y * 0.139, EYE_AT[2] + look.z * 0.139 + 0.02], r: [tilt.x, tilt.y, tilt.z], s: [0.022, 0.012, 0.022], c: '#ffffff' });
  for (const p of lidParts(-1)) parts.push(p);
  // Horns: two stubby ones, ringed, leaning back.
  for (const sx of [-1, 1]) {
    parts.push({ g: new THREE.ConeGeometry(0.095, 0.38, 10), p: [sx * 0.21, 0.56, -0.23], r: [-0.95, 0, -sx * 0.35], c: HORN });
    parts.push({ g: new THREE.TorusGeometry(0.075, 0.014, 5, 10), p: [sx * 0.2, 0.52, -0.18], r: [Math.PI / 2 - 0.95, 0, -sx * 0.35], c: '#e2d3a2' });
  }
  // Freckles on the crown, and the first knobs of the row that runs down its back.
  for (const [x, z, s] of [[0.0, 0.14, 0.05], [-0.1, 0.02, 0.04], [0.11, -0.02, 0.035], [0.02, 0.3, 0.035]] as const) {
    parts.push({ g: ball(1, 8, 5), p: [x, 0.59 - Math.abs(x) * 0.25 - (z > 0.2 ? 0.07 : 0), z], s: [s, 0.016, s], c: GREEN_DARK });
  }
  knob(parts, 0, 0.54, -0.2, 0.09, 0);
  return parts;
}

/** An eyelid: a dome over the eye in the lighter green, with the dark line of lashes along its front edge. */
function lidParts(sx: number): Part[] {
  const at: V3 = sx < 0 ? [-EYE_AT[0], EYE_AT[1], EYE_AT[2]] : [0, 0, 0];
  return [
    { g: new THREE.SphereGeometry(EYE_R + 0.028, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2 + 0.25), p: at, c: GREEN_LIGHT },
    { g: new THREE.TorusGeometry(EYE_R + 0.024, 0.022, 5, 14, Math.PI * 0.9), p: [at[0], at[1] - 0.014, at[2]], r: [Math.PI / 2, 0, Math.PI * 0.05], c: INK },
  ];
}

/** An ear: a little fin behind the cheek, three ribs and apricot skin between them. Drawn about its root, pointing along +x. */
function earParts(): Part[] {
  const parts: Part[] = [];
  const pts: number[] = [];
  const rays: [number, number][] = [[-0.5, 0.22], [0, 0.29], [0.5, 0.22]];
  for (let i = 0; i < 2; i++) {
    const [a0, r0] = rays[i];
    const [a1, r1] = rays[i + 1];
    const am = (a0 + a1) / 2;
    const rm = (r0 + r1) * 0.38;
    const P = (a: number, r: number) => [Math.cos(a) * r, 0.02, Math.sin(a) * r];
    pts.push(0, 0, 0, ...P(a1, r1), ...P(am, rm), 0, 0, 0, ...P(am, rm), ...P(a0, r0));
  }
  const skin = new THREE.BufferGeometry();
  skin.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pts), 3));
  skin.computeVertexNormals();
  parts.push({ g: skin, c: KNOB });
  for (const [a, r] of rays) {
    const rib = cyl(0.012, 0.024, r, 5);
    rib.rotateZ(-Math.PI / 2);
    rib.translate(r / 2, 0.02, 0);
    rib.rotateY(-a);
    parts.push({ g: rib, c: GREEN_DARK });
  }
  return parts;
}

/** A little gold crown, lying where it slid to. */
function crownParts(parts: Part[], at: V3, turn: V3): void {
  const m = new THREE.Matrix4().compose(new THREE.Vector3(...at), new THREE.Quaternion().setFromEuler(new THREE.Euler(...turn)), new THREE.Vector3(1, 1, 1));
  const add = (g: THREE.BufferGeometry, c: string) => {
    g.applyMatrix4(m);
    parts.push({ g, c });
  };
  const band = new THREE.CylinderGeometry(0.11, 0.1, 0.07, 14, 1, true);
  band.translate(0, 0.035, 0);
  add(band, '#ffd95e');
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * 6.28;
    const point = new THREE.ConeGeometry(0.035, 0.09, 4);
    point.translate(Math.cos(a) * 0.105, 0.11, Math.sin(a) * 0.105);
    add(point, '#ffe27a');
    const pearl = ball(0.018, 6, 5);
    pearl.translate(Math.cos(a) * 0.105, 0.165, Math.sin(a) * 0.105);
    add(pearl, '#f6f0e6');
    const jewel = ball(0.02, 6, 5);
    jewel.translate(Math.cos(a + 0.63) * 0.108, 0.035, Math.sin(a + 0.63) * 0.108);
    add(jewel, i % 2 ? '#5ac8d8' : '#d05a78');
  }
}

/* ── the dragon ───────────────────────────────────────────────────── */

const TAIL_RINGS = 34;
const TAIL_KNOBS = 9;
/** Module-level scratch: a tick allocates nothing. */
const O = new THREE.Object3D();

function Dragon() {
  const neck = useRef<THREE.Mesh | null>(null);
  const body = useRef<THREE.Mesh | null>(null);
  const shoulder = useRef<THREE.Mesh | null>(null);
  const haunch = useRef<THREE.Mesh | null>(null);
  const head = useRef<THREE.Group | null>(null);
  const lid = useRef<THREE.Mesh | null>(null);
  const ears = useRef<(THREE.Mesh | null)[]>([null, null]);
  const tail = useRef<THREE.Mesh | null>(null);
  const knobs = useRef<THREE.InstancedMesh | null>(null);
  const spade = useRef<THREE.Mesh | null>(null);

  const neckGeo = useFused(() => fuse(hideParts()), []);
  const bodyGeo = useFused(() => fuse(bodyParts()), []);
  const shoulderGeo = useFused(() => fuse(bulgeParts(-1)), []);
  const haunchGeo = useFused(() => fuse(bulgeParts(1)), []);
  const headGeo = useFused(() => fuse(headParts()), []);
  const lidGeo = useFused(() => fuse(lidParts(1)), []);
  const earGeo = useFused(() => fuse(earParts()), []);
  const knobGeo = useFused(() => {
    const parts: Part[] = [];
    knob(parts, 0, 0, 0, 1, 0);
    return fuse(parts);
  }, []);
  const spadeGeo = useFused(() => {
    // The end of the tail: a soft spade, like the one on a playing card, lying flat. Drawn pointing along +z.
    const shape = new THREE.Shape();
    shape.moveTo(0, -0.06);
    shape.bezierCurveTo(0.26, -0.1, 0.3, 0.14, 0, 0.42);
    shape.bezierCurveTo(-0.3, 0.14, -0.26, -0.1, 0, -0.06);
    const g = new THREE.ExtrudeGeometry(shape, { depth: 0.07, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.02, bevelSegments: 2, curveSegments: 10 });
    g.rotateX(Math.PI / 2);
    g.translate(0, 0.1, 0);
    return fuse([{ g, c: KNOB }, { g: ball(1, 8, 5), p: [0, 0.1, 0.16], s: [0.07, 0.03, 0.1], c: KNOB_LIGHT }]);
  }, []);
  // The tail at rest, ring by ring: x, z, girth, and how much of the swish it takes (0 at the root, 1 at the tip).
  const rest = useMemo(() => {
    const line = along(TAIL, TAIL_RINGS);
    const x = new Float32Array(TAIL_RINGS);
    const z = new Float32Array(TAIL_RINGS);
    const r = new Float32Array(TAIL_RINGS);
    const w = new Float32Array(TAIL_RINGS);
    line.forEach((p, i) => {
      x[i] = p[0];
      z[i] = p[1];
      r[i] = p[2];
      w[i] = Math.max(0, (i / (TAIL_RINGS - 1) - 0.14) / 0.86);
    });
    return { x, z, r, w };
  }, []);
  const tailGeo = useFused(() => {
    // Built once at rest for its faces, colours and normals; a tick only moves its points.
    const line: number[][] = [];
    for (let i = 0; i < TAIL_RINGS; i++) line.push([rest.x[i], rest.z[i], rest.r[i] * 0.9, rest.r[i]]);
    return lyingBody(line, 57);
  }, [rest]);

  const tick = useMemo(
    () => (t: number) => {
      // Breathing: in and out, a little longer out than in.
      const breath = Math.sin((t / BREATH.seconds) * Math.PI * 2);
      const b = body.current;
      if (b) b.scale.set(1, 1 + breath * BREATH.swell * 0.9, 1);
      const nk = neck.current;
      if (nk) nk.scale.set(1, 1 + breath * BREATH.swell * 0.9, 1);
      const s = shoulder.current;
      if (s) s.scale.set(1 + breath * BREATH.swell, 1 + breath * BREATH.swell, 1 + breath * BREATH.swell * 0.6);
      const hn = haunch.current;
      if (hn) hn.scale.set(1 + breath * BREATH.swell * 0.8, 1 + breath * BREATH.swell * 0.8, 1 + breath * BREATH.swell * 0.5);
      // The head lifts a hair with each breath and settles.
      const h = head.current;
      if (h) h.rotation.set(-0.018 - breath * 0.014, HEAD.yaw + 0.012 * Math.sin(t * 0.21), 0.01 * Math.sin(t * 0.33));
      // The eye on the board's side: the lid tips back to open.
      const l = lid.current;
      if (l) l.rotation.x = -1.25 * eyeOpen(t);
      // An ear flicks now and then: a quick out and back, then still for a long while.
      for (let i = 0; i < 2; i++) {
        const e = ears.current[i];
        if (!e) continue;
        const u = (t * 0.13 + i * 0.37) % 1;
        const flick = u < 0.08 ? Math.sin((u / 0.08) * Math.PI) : 0;
        // Laid well back along the head: the one on the board's side must not reach out over the tray, flick and all.
        e.rotation.set(0, (i === 0 ? Math.PI : 0) + (i === 0 ? -1 : 1) * (EAR.back - flick * EAR.flick), (i === 0 ? -1 : 1) * 0.25, 'YXZ');
      }
      // The tail: a slow swish that runs down it to the tip.
      const tg = tail.current;
      const phase = (t / TAIL_SWISH.seconds) * Math.PI * 2;
      if (tg) {
        const p = tg.geometry.getAttribute('position') as THREE.BufferAttribute;
        const a = p.array as Float32Array;
        for (let i = 0; i < TAIL_RINGS; i++) {
          const w = rest.w[i];
          const cx = rest.x[i] + TAIL_SWISH.reach * w * Math.sqrt(w) * Math.sin(phase - w * 1.9);
          const r = rest.r[i];
          for (let j = 0; j <= RING; j++) {
            const k = (i * (RING + 1) + j) * 3;
            const th = ringAngle(j);
            a[k] = cx + Math.cos(th) * r;
            a[k + 1] = r * 0.9 + Math.sin(th) * r * 0.9;
            a[k + 2] = rest.z[i];
          }
        }
        p.needsUpdate = true;
      }
      const kn = knobs.current;
      if (kn) {
        for (let n = 0; n < TAIL_KNOBS; n++) {
          const i = 1 + Math.round((n * (TAIL_RINGS - 5)) / (TAIL_KNOBS - 1));
          const w = rest.w[i];
          const r = rest.r[i];
          O.position.set(rest.x[i] + TAIL_SWISH.reach * w * Math.sqrt(w) * Math.sin(phase - w * 1.9), r * 1.8 - 0.02, rest.z[i]);
          O.rotation.set(0, 0, 0);
          O.scale.setScalar(0.08 + r * 0.4);
          O.updateMatrix();
          kn.setMatrixAt(n, O.matrix);
        }
        kn.instanceMatrix.needsUpdate = true;
      }
      const sp = spade.current;
      if (sp) {
        const i = TAIL_RINGS - 1;
        const tipX = rest.x[i] + TAIL_SWISH.reach * Math.sin(phase - 1.9);
        const w = rest.w[i - 3];
        const backX = rest.x[i - 3] + TAIL_SWISH.reach * w * Math.sqrt(w) * Math.sin(phase - w * 1.9);
        sp.position.set(tipX, 0, rest.z[i]);
        sp.rotation.set(0, Math.atan2(tipX - backX, rest.z[i] - rest.z[i - 3]), 0);
      }
    },
    [rest],
  );
  useSceneryTick(tick);
  useLayoutEffect(() => tick(0), [tick]);

  const skin = <meshStandardMaterial vertexColors roughness={0.62} side={THREE.DoubleSide} />;
  // The neck, back and tail, and the two rounds of the body, wear scales; the face and the plates do not.
  const scales = scaleTexture();
  const scaly = <meshStandardMaterial vertexColors map={scales} roughness={0.62} side={THREE.DoubleSide} />;
  return (
    <group>
      <mesh ref={neck} geometry={neckGeo}>
        {scaly}
      </mesh>
      <mesh ref={body} geometry={bodyGeo}>
        {skin}
      </mesh>
      <mesh ref={shoulder} geometry={shoulderGeo} position={[-3.34, 0, -6.95]} rotation={[0, 0.45, 0]}>
        {scaly}
      </mesh>
      <mesh ref={haunch} geometry={haunchGeo} position={[3.34, 0, -6.95]} rotation={[0, -0.45, 0]}>
        {scaly}
      </mesh>
      <mesh ref={tail} geometry={tailGeo} frustumCulled={false}>
        {scaly}
      </mesh>
      <instancedMesh ref={knobs} args={[knobGeo, undefined, TAIL_KNOBS]} frustumCulled={false}>
        {skin}
      </instancedMesh>
      <mesh ref={spade} geometry={spadeGeo}>
        {skin}
      </mesh>
      <group ref={head} position={[HEAD.x, HEAD.y, HEAD.z]} scale={HEAD.scale}>
        <mesh geometry={headGeo}>{skin}</mesh>
        <mesh ref={lid} geometry={lidGeo} position={EYE_AT}>
          {skin}
        </mesh>
        {[-1, 1].map((sx, i) => (
          <mesh
            key={sx}
            ref={(m) => {
              ears.current[i] = m;
            }}
            geometry={earGeo}
            position={[sx * EAR.root, 0.4, -0.06]}
          >
            {skin}
          </mesh>
        ))}
      </group>
    </group>
  );
}

/* ── its gold ─────────────────────────────────────────────────────── */

/** The heap of gold under its chin: a wide low mound of coins, a crown that has slid down the front of it, a goblet on its side. */
function Hoard() {
  const geo = useFused(() => {
    const parts: Part[] = [];
    goldMound(parts, HOARD.r, HOARD.h, 77, 1.25);
    crownParts(parts, [0.3, 0.13, 0.4], [0.5, 0.4, -0.35]);
    for (let i = 0; i < 6; i++) coin(parts, 0.1 + i * 0.09, 0.011, 0.66 + jit(i, 3) * 0.14, 300 + i, 0.066, 0.05);
    return fuse(parts);
  }, []);
  return (
    <mesh geometry={geo} position={[HOARD.x, 0, HOARD.z]}>
      <GoldMaterial />
    </mesh>
  );
}

/** Where the gold glints: on the hoard, and on every heap and chest that stands round the tray. [x, y, z, size, phase]. */
const GLINTS: readonly (readonly [number, number, number, number, number])[] = (() => {
  const out: [number, number, number, number, number][] = [
    [HOARD.x + 0.34, 0.3, HOARD.z + 0.36, 0.3, 0],
    [HOARD.x - 0.3, 0.26, HOARD.z + 0.2, 0.24, 2.1],
    [HOARD.x + 0.42, 0.14, HOARD.z - 0.1, 0.22, 4.4],
  ];
  ARENA_THEMES.dragonpeak.props.forEach((p, i) => {
    if (p.kind !== 'coinHeap' && p.kind !== 'hoardChest') return;
    const k = p.scale ?? 1;
    const up = p.kind === 'hoardChest' ? 0.52 : 0.3;
    out.push([p.x + 0.1 * k, up * k, p.z - 0.08 * k, 0.26, i * 1.7 + 1]);
    out.push([p.x - 0.14 * k, up * k * 0.8, p.z + 0.16 * k, 0.2, i * 2.9 + 3]);
  });
  return out;
})();

/** A four-pointed star of light, soft at the ends. */
function glintTexture(): THREE.Texture {
  return cachedTexture('dragonpeak:glint', () => {
    const N = 48;
    const data = new Uint8Array(N * N * 4);
    for (let y = 0; y < N; y++) {
      for (let x = 0; x < N; x++) {
        const dx = Math.abs(x - 23.5) / 23.5;
        const dy = Math.abs(y - 23.5) / 23.5;
        const arm = Math.max(0, 1 - dx) * Math.max(0, 1 - dy * 14) + Math.max(0, 1 - dy) * Math.max(0, 1 - dx * 14);
        const core = Math.max(0, 1 - Math.hypot(dx, dy) * 3.2);
        const a = Math.min(1, arm * arm * 1.4 + core * core * 1.6);
        const i = (y * N + x) * 4;
        data[i] = 255;
        data[i + 1] = 248;
        data[i + 2] = 214;
        data[i + 3] = Math.round(a * 255);
      }
    }
    const t = new THREE.DataTexture(data, N, N);
    t.colorSpace = THREE.SRGBColorSpace;
    t.magFilter = THREE.LinearFilter;
    t.minFilter = THREE.LinearFilter;
    t.needsUpdate = true;
    return t;
  });
}

/**
 * The gold catching the light: a star of it on one coin or another,
 * swelling and going, never two at once in the same place and never
 * quick. Flat to the sky, which is where this camera is.
 */
function Glints() {
  const mesh = useRef<THREE.InstancedMesh | null>(null);
  const map = glintTexture();
  const tick = useMemo(
    () => (t: number) => {
      const m = mesh.current;
      if (!m) return;
      for (let i = 0; i < GLINTS.length; i++) {
        const g = GLINTS[i];
        // Lit for about a third of its round, with a slow rise and fall.
        const u = Math.sin(t * 0.55 + g[4]);
        const on = u > 0.35 ? (u - 0.35) / 0.65 : 0;
        O.position.set(g[0], g[1] + 0.06, g[2]);
        O.rotation.set(-Math.PI / 2, 0, 0.3 + i);
        O.scale.setScalar(g[3] * (0.25 + 0.75 * on) * (on > 0 ? 1 : 0.0001));
        O.updateMatrix();
        m.setMatrixAt(i, O.matrix);
      }
      m.instanceMatrix.needsUpdate = true;
    },
    [],
  );
  useSceneryTick(tick);
  useLayoutEffect(() => tick(0), [tick]);
  return (
    <instancedMesh ref={mesh} args={[undefined, undefined, GLINTS.length]} frustumCulled={false} renderOrder={5}>
      <planeGeometry args={[1, 1]} />
      <meshBasicMaterial map={map} transparent depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} />
    </instancedMesh>
  );
}

/* ── smoke rings ──────────────────────────────────────────────────── */

/** Where the rings leave: the end of its snout, between the nostrils. */
const NOSE: V3 = [HEAD.x + Math.sin(HEAD.yaw) * 0.86 * HEAD.scale, HEAD.y + 0.5 * HEAD.scale, HEAD.z + Math.cos(HEAD.yaw) * 0.86 * HEAD.scale];

/**
 * Smoke rings from its nose: one at the top of every breath. Each rises
 * slowly, widening and thinning as it goes, drifts a little away from
 * the board, and is gone before the one after the next is born. Flat to
 * the sky, so from above a ring is a ring.
 */
function SmokeRings() {
  const rings = useRef<(THREE.Mesh | null)[]>([]);
  const mats = useRef<(THREE.MeshBasicMaterial | null)[]>([]);
  const tick = useMemo(
    () => (t: number) => {
      const life = BREATH.seconds * SMOKE.rings;
      for (let i = 0; i < SMOKE.rings; i++) {
        const m = rings.current[i];
        const mat = mats.current[i];
        if (!m || !mat) continue;
        const u = ((t / life + i / SMOKE.rings) % 1 + 1) % 1;
        const ease = 1 - (1 - u) * (1 - u);
        const size = SMOKE.from + (SMOKE.to - SMOKE.from) * ease;
        // Out in front of the snout and up, never back over its face, and never out over the tray.
        // Along the top of the wall, toward the player: each ring is clear of the one before it (SMOKE.drift).
        m.position.set(NOSE[0] - 0.08 * ease + 0.03 * Math.sin(t * 0.6 + i * 2), NOSE[1] + 0.02 + SMOKE.rise * ease, NOSE[2] + 0.3 + SMOKE.drift * u);
        m.rotation.set(Math.PI / 2 + 0.12 * Math.sin(t * 0.5 + i), 0, 0.1 * Math.sin(t * 0.4 + i * 1.3));
        m.scale.set(size, size, size * 3);
        // Solid when it leaves, then thinning to nothing.
        mat.opacity = u < 0.05 ? u / 0.05 : 0.95 * (1 - u) * (1 - u * 0.2);
      }
    },
    [],
  );
  useSceneryTick(tick);
  useLayoutEffect(() => tick(0), [tick]);
  return (
    <group>
      {Array.from({ length: SMOKE.rings }, (_, i) => (
        <mesh
          key={i}
          ref={(m) => {
            rings.current[i] = m;
          }}
          renderOrder={6}
        >
          <torusGeometry args={[1, 0.13, 8, 28]} />
          <meshBasicMaterial
            ref={(m) => {
              mats.current[i] = m;
            }}
            color="#fbf6f0"
            transparent
            depthWrite={false}
            toneMapped={false}
          />
        </mesh>
      ))}
    </group>
  );
}

/* ── birds ────────────────────────────────────────────────────────── */

const BIRD_BACK = '#4f90d2';
const BIRD_WING = '#3f78ba';

/** A small bird's body, seen from above: a blue back, a pale throat, a wedge of tail with white corners, an orange bill. Along +z. */
function birdBody(): THREE.BufferGeometry {
  const parts: Part[] = [];
  parts.push({ g: ball(1, 10, 7), p: [0, 0, 0], s: [0.05, 0.042, 0.085], c: BIRD_BACK });
  parts.push({ g: ball(1, 10, 7), p: [0, 0.012, 0.075], s: [0.04, 0.038, 0.042], c: BIRD_BACK });
  parts.push({ g: ball(1, 8, 5), p: [0, -0.012, 0.03], s: [0.044, 0.03, 0.07], c: '#f6f0e2' });
  parts.push({ g: new THREE.ConeGeometry(0.014, 0.04, 5), p: [0, 0.008, 0.125], r: [Math.PI / 2, 0, 0], c: '#f0a040' });
  for (const sx of [-1, 1]) parts.push({ g: ball(0.008, 5, 4), p: [sx * 0.026, 0.03, 0.09], c: '#15151a' });
  parts.push({ g: box(0.05, 0.008, 0.09), p: [0, 0.006, -0.115], c: BIRD_WING });
  for (const sx of [-1, 1]) parts.push({ g: box(0.016, 0.009, 0.04), p: [sx * 0.022, 0.007, -0.15], r: [0, sx * 0.25, 0], c: '#f6f0e2' });
  return fuse(parts);
}

/** One wing, drawn from the shoulder out along +x: a long triangle swept back, darker than the back, white at the tip. */
function birdWing(): THREE.BufferGeometry {
  const mk = (pts: number[], c: string): Part => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pts), 3));
    g.computeVertexNormals();
    return { g, c };
  };
  return fuse([
    mk([0, 0, 0.045, 0.13, 0, -0.02, 0, 0, -0.05, 0, 0, 0.045, 0.1, 0, 0.03, 0.13, 0, -0.02], BIRD_WING),
    mk([0.1, 0.001, 0.03, 0.19, 0.001, -0.07, 0.13, 0.001, -0.02], '#f6f0e2'),
  ]);
}

/**
 * Small birds going round: each on its own slow oval over a strip or
 * over the dragon's haunch, banking into the turn, beating a few times
 * and gliding. Never over the tray. One more has settled on the dragon's
 * head between its horns, and looks about.
 */
function Birds() {
  const bodies = useRef<THREE.InstancedMesh | null>(null);
  const wings = useRef<THREE.InstancedMesh | null>(null);
  const body = useFused(birdBody, []);
  const wingGeo = useFused(birdWing, []);
  const COUNT = BIRDS.length + 1;
  const tick = useMemo(
    () => (t: number) => {
      const bm = bodies.current;
      const wm = wings.current;
      if (!bm || !wm) return;
      for (let i = 0; i < COUNT; i++) {
        let x: number;
        let y: number;
        let z: number;
        let yaw: number;
        let bank = 0;
        let lift: number;
        let size = 1.9;
        if (i < BIRDS.length) {
          const b = BIRDS[i];
          const dir = i % 2 ? -1 : 1;
          const a = dir * ((t / b[5]) * Math.PI * 2) + b[6];
          x = b[0] + Math.cos(a) * b[2];
          z = b[1] + Math.sin(a) * b[3];
          y = b[4] + 0.08 * Math.sin(t * 0.7 + i);
          yaw = Math.atan2(-Math.sin(a) * b[2] * dir, Math.cos(a) * b[3] * dir);
          bank = -dir * 0.3;
          // A few beats, then a glide with the wings held a little up.
          const beat = Math.sin(t * 0.9 + i * 2) > -0.2 ? Math.sin(t * 7 + i) : 0.25;
          lift = 0.15 + beat * 0.55;
        } else {
          // The one on the dragon's head: wings shut, turning to look one way and the other, a bob now and then.
          x = HEAD.x + 0.02;
          y = HEAD.y + 0.63 * HEAD.scale + 0.012 * Math.max(0, Math.sin(t * 1.7));
          z = HEAD.z - 0.02;
          yaw = 0.5 + 0.7 * Math.sin(t * 0.31) * Math.sin(t * 0.13 + 1);
          lift = -1.25;
          size = 1.45;
        }
        O.position.set(x, y, z);
        O.rotation.set(0, yaw, bank, 'YXZ');
        O.scale.setScalar(size);
        O.updateMatrix();
        bm.setMatrixAt(i, O.matrix);
        for (let side = 0; side < 2; side++) {
          const sgn = side === 0 ? 1 : -1;
          O.rotation.set(0, yaw, bank + sgn * lift, 'YXZ');
          O.scale.set(sgn * size, size, size);
          O.updateMatrix();
          wm.setMatrixAt(i * 2 + side, O.matrix);
        }
      }
      bm.instanceMatrix.needsUpdate = true;
      wm.instanceMatrix.needsUpdate = true;
    },
    [COUNT],
  );
  useSceneryTick(tick);
  useLayoutEffect(() => tick(0), [tick]);
  return (
    <group>
      <instancedMesh ref={bodies} args={[body, undefined, COUNT]} frustumCulled={false}>
        <meshStandardMaterial vertexColors roughness={0.7} />
      </instancedMesh>
      <instancedMesh ref={wings} args={[wingGeo, undefined, COUNT * 2]} frustumCulled={false}>
        <meshStandardMaterial vertexColors roughness={0.7} side={THREE.DoubleSide} />
      </instancedMesh>
    </group>
  );
}

/* ── all of it ────────────────────────────────────────────────────── */

export function DragonLife() {
  return (
    <group>
      <Hoard />
      <Dragon />
      <SmokeRings />
      <Birds />
      <Glints />
    </group>
  );
}
