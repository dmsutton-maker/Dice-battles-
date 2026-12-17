import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { assert, assertEqual, note, suite, test } from './harness';
import { PRISONER_COLORS } from '../src/game/colors';
import { LADDER_SKINS, PASS_SKINS, skinById, STORE_SKINS } from '../src/game/diceSkins';
import { MOAT } from '../src/game/obstacles';
import {
  LEAF_HALF_WIDTH,
  LEAF_PICTURE,
  leafAt,
  leafCover,
  leafHalfWidth,
  leafPicture,
  leafPicturesPaintedForTests,
  resetLeafPictureForTests,
} from '../src/dice/bambooLeaf';
import { fitCamera, menuCamera } from '../src/demo/cameraFit';
import { DiceBamboo, LEAF_AFLOAT, LEAF_FLYING, LEAF_IDLE, LEAF_RING, LEAN_FORE, LEAN_SIDE } from '../src/dice/diceBamboo';
import type { Leaf } from '../src/dice/diceBamboo';
import { createDieEffect } from '../src/dice/dieEffect';
import type { DieEffect, DieSample } from '../src/dice/dieEffect';
import { dieFacePixels, FACE_FRAMES, patternPixels, STICKER_FRACTION } from '../src/dice/patterns';
import { alongHoop, firstIsOver, HOOPS, JOINTS, paintBambooCard } from '../src/dice/paintBamboo';
import { TUNING } from '../src/game/tuning';

/*
  The Bamboo dice, the level 12 Gold die of the season "Bamboo &
  Blossom" (docs/seasons-3-to-8.md). One file per die, so two dice built
  side by side never edit the same test file.
*/

const ID = 'bamboo';
const B = TUNING.bamboo;
const HALF = TUNING.dieSize / 2;
const FRAME = 1 / 60;
const S = 64;
/** From the middle of the biggest leaf to either end of it. */
const REACH = (B.leafLength / 2) * 1.14;
/** The corners of a die on the floor reach this far from its middle, whichever way it has turned. */
const CORNERS = HALF * Math.SQRT2;
/** The floor of the board, from its middle to the inside of a wall. */
const HALF_W = TUNING.tray.innerWidth / 2;
const HALF_D = TUNING.tray.innerDepth / 2;
/** Long enough for every leaf of a ring to have come down. */
const SETTLED = B.ringSettle * 1.25 + 0.05;

function die(x = 0, z = 0, moving = false): DieSample {
  return { x, y: HALF, z, vx: 0, vy: 0, vz: 0, quaternion: new THREE.Quaternion(), moving };
}

function run(fx: DieEffect, dice: DieSample[], seconds: number, from = 0, each?: () => void): void {
  for (let t = from; t < from + seconds; t += FRAME) {
    fx.update(FRAME, t, dice, 1000);
    each?.();
  }
}

/** Drop die `i` from a height onto (x, z), one frame at a time, moving sideways at (vx, vz) as it comes. */
function dropOnto(fx: DieEffect, dice: DieSample[], x: number, z: number, i = 0, vx = 0, vz = 0, each?: () => void): void {
  const d = dice[i];
  d.x = x;
  d.z = z;
  d.vx = vx;
  d.vz = vz;
  d.moving = true;
  for (let y = 2.5; y > HALF; y -= 0.15) {
    d.y = y;
    d.vy = -8;
    fx.update(FRAME, 0, dice, 1000);
    each?.();
  }
  d.y = HALF;
  d.vy = 0;
  fx.update(FRAME, 0, dice, 1000);
  each?.();
}

/** Die `i` stops where it is. */
function rest(dice: DieSample[], i = 0): void {
  dice[i].vx = dice[i].vy = dice[i].vz = 0;
  dice[i].moving = false;
}

/** The leaves that can be seen right now, of one kind or of every kind. */
function seen(fx: DiceBamboo, mode?: number): Leaf[] {
  return fx.leaves.filter((l) => l.mode !== LEAF_IDLE && (mode === undefined || l.mode === mode) && l.mesh.visible && l.material.opacity > 0.02);
}

/** The two ends and the middle of a leaf, wherever it is and however it is turned. */
function ends(leaf: Leaf): THREE.Vector3[] {
  leaf.mesh.updateMatrix();
  // In the leaf's own frame: its matrix carries its size.
  const half = B.leafLength / 2;
  return [new THREE.Vector3(0, 0, -half), new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0, half)].map((p) => p.applyMatrix4(leaf.mesh.matrix));
}

/**
 * Does the battle camera's line of sight past (px, py, pz) come down on
 * the top of die `d`? The camera stands over the near end of the board
 * (+z) and looks down and away: its line past a point carries on DOWN,
 * toward -z by `fore` for each unit of height and sideways by `side`
 * (cameraFit.ts; LEAN_FORE and LEAN_SIDE are the most of each). "On the
 * top" as the playbook's rule measures it for every effect: within 0.9
 * of half a die of its centre line.
 */
function sightMeetsTop(px: number, py: number, pz: number, d: DieSample, fore: number, side: number): boolean {
  const drop = py - (d.y + HALF);
  if (drop <= 0) return false;
  return Math.hypot(px + side * drop - d.x, pz - fore * drop - d.z) <= HALF * 0.9;
}

/** Is any part of this leaf between the battle camera and the top of die `d`, from anywhere on the board? */
function hidesTheRoll(leaf: Leaf, d: DieSample): boolean {
  for (const p of ends(leaf)) {
    for (const fore of [0, 0.15, 0.3, 0.45, 0.6]) for (const side of [-0.2, 0, 0.2]) if (sightMeetsTop(p.x, p.y, p.z, d, fore, side)) return true;
  }
  return false;
}

const toLab = (hex: string) => {
  const n = parseInt(hex.slice(1), 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
    const c = v / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  const x = (r * 0.4124 + g * 0.3576 + b * 0.1805) / 0.9505;
  const y = r * 0.2126 + g * 0.7152 + b * 0.0722;
  const z = (r * 0.0193 + g * 0.1192 + b * 0.9505) / 1.089;
  const f = (t: number) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  return [116 * f(y) - 16, 500 * (f(x) - f(y)), 200 * (f(y) - f(z))];
};

const lum = (px: ArrayLike<number>, i: number) => 0.2126 * px[i] + 0.7152 * px[i + 1] + 0.0722 * px[i + 2];
/**
 * Is this texel LEAF rather than cane? A leaf is far greener than it is
 * red; the canes are olive and gold, nearly as red as they are green
 * (the greenest cane, #5b7a2e, is 31 greener than red; a leaf in the
 * shade, #3f7a2a, is 59).
 */
const isLeaf = (px: ArrayLike<number>, i: number) => px[i + 1] - px[i] > 44 && px[i + 1] > 100;
/** Is this texel CANE: lit bamboo, neither the dark inside the weave nor a leaf? */
const isCane = (px: ArrayLike<number>, i: number) => lum(px, i) > 78 && !isLeaf(px, i);

/** Each side of the painted die, and where each of its texels is on the cube (-32..32). */
function paintedSides() {
  const skin = skinById(ID);
  return FACE_FRAMES.map((F, face) => {
    const px = dieFacePixels(skin.pattern as never, skin.body, skin.body, face);
    const at = (tx: number, ty: number) => {
      const u = tx + 0.5 - S / 2;
      const v = ty + 0.5 - S / 2;
      return [0, 1, 2].map((k) => F.n[k] * (S / 2) + F.u[k] * u + F.v[k] * v);
    };
    return { F, face, px, at };
  });
}

suite('bamboo dice · the skin', () => {
  test('a pass die with its own effect, and nowhere else', () => {
    const skin = skinById(ID);
    assertEqual(skin.id, ID, 'the dice exist');
    assertEqual(skin.effect, ID, 'the wrong effect');
    assert(skin.pass === true, 'not a pass die');
    assertEqual(skin.price, undefined, 'for sale');
    assert(PASS_SKINS.includes(skin), 'not listed with the pass dice');
    assert(!STORE_SKINS.includes(skin) && !LADDER_SKINS.includes(skin), 'on the shelf or the ladder');
    assert(createDieEffect(ID, 2, null) instanceof DiceBamboo, 'the scene would build some other effect for it');
  });

  test('no colour its painter mixes could be mistaken for a face', () => {
    /*
      screen.test.ts reads every hex between COLOR_PAINTERS and COLOR_IDS
      in patterns.ts. This painter and its leaf live in their own files,
      which that scan never opens, so the same rule (ΔLab over 12 from
      all six faces) is held here, for both. Bamboo sits between the
      Green face and the Yellow one, so the bar here is higher: 25.
    */
    const source = readFileSync('src/dice/paintBamboo.ts', 'utf8') + readFileSync('src/dice/bambooLeaf.ts', 'utf8');
    const hexes = [...new Set(source.match(/#[0-9a-f]{6}/g) ?? [])];
    assert(hexes.length >= 12, `only ${hexes.length} colours found in the painter: the scan is broken`);
    let tightest = Infinity;
    let tightestIs = '';
    for (const hex of hexes) {
      for (const face of PRISONER_COLORS) {
        const a = toLab(hex);
        const b = toLab(face.hex);
        const d = Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
        if (d < tightest) {
          tightest = d;
          tightestIs = `${hex} from ${face.label}`;
        }
        assert(d > 25, `the painter mixes ${hex}, only ΔLab ${d.toFixed(1)} from the ${face.label} face`);
      }
    }
    // The shell itself: the plan asked for it to be checked against Green and Yellow.
    const body = toLab(skinById(ID).body);
    for (const face of PRISONER_COLORS) {
      const b = toLab(face.hex);
      const d = Math.hypot(body[0] - b[0], body[1] - b[1], body[2] - b[2]);
      assert(d > 40, `the shell is only ΔLab ${d.toFixed(1)} from the ${face.label} face`);
    }
    note(`bamboo dice: ${hexes.length} painted colours, the tightest ΔLab ${tightest.toFixed(1)} (${tightestIs})`);
  });

  test('the shelf card has a spray of leaves in the middle, the right way up', () => {
    const skin = skinById(ID);
    const shell = patternPixels(skin.pattern as never, skin.body, skin.body);
    const card = shell.slice();
    paintBambooCard(card);
    let leafy = 0;
    let changed = 0;
    // How far the leaves spread, left to right, high in the hollow and low in it.
    const spread = (from: number, to: number) => {
      let lo = S;
      let hi = 0;
      for (let y = from; y < to; y++) {
        for (let x = 0; x < S; x++) {
          if (Math.hypot(x + 0.5 - S / 2, y + 0.5 - S / 2) < STICKER_FRACTION * S && isLeaf(card, (y * S + x) * 3)) {
            lo = Math.min(lo, x);
            hi = Math.max(hi, x);
          }
        }
      }
      return Math.max(0, hi - lo);
    };
    let outside = 0;
    const r = STICKER_FRACTION * S;
    for (let y = 0; y < S; y++) {
      for (let x = 0; x < S; x++) {
        const i = (y * S + x) * 3;
        const d = Math.hypot(x + 0.5 - S / 2, y + 0.5 - S / 2);
        const differs = card[i] !== shell[i] || card[i + 1] !== shell[i + 1] || card[i + 2] !== shell[i + 2];
        if (d > r + 2) {
          if (differs) outside++;
          continue;
        }
        if (differs) changed++;
        if (d < r && isLeaf(card, i)) leafy++;
      }
    }
    assert(leafy > 220, `only ${leafy} texels of leaf in the middle of the card: a ring round nothing`);
    assert(changed > 900, 'the card paints almost nothing in the middle');
    assertEqual(outside, 0, 'the card paints over the canes round the middle');
    // The spray springs from low in the hollow and opens upward. The
    // picture's rows run downward, so it is wide in the upper rows and
    // narrow in the lower ones; upside down it would be the other way.
    const high = spread(22, 32);
    const low = spread(42, 47);
    assert(high > 24 && high > low * 2, `the spray is ${high} texels wide above the middle of the card and ${low} near the bottom: it hangs down, the card is upside down`);
    // And the die's own middle is plain: nothing is painted under the sticker.
    let busy = 0;
    for (let y = 0; y < S; y++) {
      for (let x = 0; x < S - 1; x++) {
        if (Math.hypot(x + 0.5 - S / 2, y + 0.5 - S / 2) > r - 2) continue;
        const i = (y * S + x) * 3;
        if (Math.abs(lum(shell, i) - lum(shell, i + 3)) > 6) busy++;
      }
    }
    assertEqual(busy, 0, 'the shell has a design under the sticker, where nobody will see it');
  });
});

suite('bamboo dice · six canes woven round the die', () => {
  test('every side has four canes framing its colour, and the dark of the weave inside them', () => {
    for (const { px, face } of paintedSides()) {
      // Along the middle line of each of the four canes, most of the way is cane.
      for (const [fixed, alongU] of [[27.5, false], [-27.5, false], [27.5, true], [-27.5, true]] as const) {
        let cane = 0;
        let leaf = 0;
        for (let k = 0; k < S; k++) {
          const tx = alongU ? k : Math.floor(fixed + S / 2);
          const ty = alongU ? Math.floor(fixed + S / 2) : k;
          if (isCane(px, (ty * S + tx) * 3)) cane++;
          else if (isLeaf(px, (ty * S + tx) * 3)) leaf++;
        }
        // All of it is cane but where a leaf lies over it, where it passes
        // under another cane, in that cane's shadow, and the crease at each end.
        assert((cane + leaf) / S > 0.7, `side ${face}: the cane ${alongU ? 'along' : 'up'} ${fixed} is only ${Math.round(((cane + leaf) / S) * 100)}% cane and leaf`);
        assert(cane / S > 0.35, `side ${face}: the cane ${alongU ? 'along' : 'up'} ${fixed} is buried in leaves: only ${Math.round((cane / S) * 100)}% of it shows`);
      }
      // Between the canes and the ring, at each inner corner, the dark inside shows (where no leaf lies over it).
      let dark = 0;
      for (const [u, v] of [[19, 19], [-19, 19], [19, -19], [-19, -19]]) {
        const i = (Math.floor(v + S / 2) * S + Math.floor(u + S / 2)) * 3;
        if (lum(px, i) < 60 && !isLeaf(px, i)) dark++;
      }
      assert(dark >= 2, `side ${face}: only ${dark} of its four inner corners show the dark inside the weave`);
    }
  });

  test('a cane is one cane round the whole die: straight over every edge, and the same from both sides of it', () => {
    // How far round its hoop a point is must not depend on which side it is reached from.
    let checked = 0;
    for (const hoop of HOOPS) {
      const b = (hoop.axis + 1) % 3;
      const c = (hoop.axis + 2) % 3;
      // The four edges it crosses: where the other two axes are both at +-32.
      for (const sb of [1, -1]) {
        for (const sc of [1, -1]) {
          const P = [0, 0, 0];
          P[hoop.axis] = hoop.end * hoop.c;
          P[b] = sb * 32;
          P[c] = sc * 32;
          const faceB = b * 2 + (sb > 0 ? 0 : 1);
          const faceC = c * 2 + (sc > 0 ? 0 : 1);
          const one = alongHoop(hoop, P, faceB);
          const other = alongHoop(hoop, P, faceC);
          const apart = Math.abs(((one - other + 128 + 256 * 4) % 256) - 128);
          assert(apart < 1e-9, `a hoop round axis ${hoop.axis} is at ${one} from one side of an edge and ${other} from the other`);
          checked++;
        }
      }
    }
    assertEqual(checked, 24, 'six hoops cross four edges each');
  });

  test('the weave: followed round, every cane goes over, under, over, under', () => {
    for (const hoop of HOOPS) {
      const b = (hoop.axis + 1) % 3;
      const c = (hoop.axis + 2) % 3;
      // Round the hoop in order: the four sides it crosses, and on each the two canes it meets.
      const order: [number, number, number][] = [
        [c * 2, b, -1], [c * 2, b, 1],
        [b * 2, c, 1], [b * 2, c, -1],
        [c * 2 + 1, b, 1], [c * 2 + 1, b, -1],
        [b * 2 + 1, c, -1], [b * 2 + 1, c, 1],
      ];
      const overs = order.map(([face, otherAxis, otherEnd]) => {
        const normal = face >> 1;
        // firstIsOver takes the cane round the axis after the side's own first.
        const hoopIsFirst = hoop.axis === (normal + 1) % 3;
        void otherAxis;
        const firstOver = hoopIsFirst ? firstIsOver(face, hoop.end, otherEnd) : firstIsOver(face, otherEnd, hoop.end);
        return hoopIsFirst ? firstOver : !firstOver;
      });
      for (let k = 0; k < 8; k++) {
        assert(overs[k] !== overs[(k + 1) % 8], `the cane round axis ${hoop.axis} (${hoop.end > 0 ? '+' : '-'}) goes ${overs[k] ? 'over' : 'under'} twice running`);
      }
    }
  });

  test('every cane has its joints, eight of them, and none is hidden where another cane crosses it', () => {
    assertEqual(JOINTS.length, HOOPS.length, 'a cane has no joints');
    const spacings: number[] = [];
    JOINTS.forEach((joints, i) => {
      assertEqual(joints.length, 8, `cane ${i} has the wrong number of joints`);
      const hoop = HOOPS[i];
      for (const at of joints) {
        const local = ((at % S) + S) % S;
        // The crossings take the first and last ten texels of each side.
        assert(local > S / 2 - (hoop.c - hoop.h) + 4 && local < S / 2 + (hoop.c - hoop.h) - 4, `cane ${i} has a joint ${local.toFixed(1)} texels along a side, under a crossing`);
      }
      const sorted = [...joints].sort((p, q) => p - q);
      sorted.forEach((at, k) => spacings.push(((sorted[(k + 1) % 8] - at) + 256) % 256));
    });
    // No two stretches jointed alike: the spacings are not one number repeated.
    const distinct = new Set(spacings.map((d) => d.toFixed(1)));
    assert(distinct.size > 20, `the joints fall at only ${distinct.size} different spacings: stamped, not grown`);
    // And they show: on every side, each cane has pale ridges across it.
    for (const { px, face } of paintedSides()) {
      let ridges = 0;
      for (const fixed of [27.5, -27.5]) {
        for (const alongU of [false, true]) {
          let was = false;
          for (let k = 12; k < S - 12; k++) {
            const tx = alongU ? k : Math.floor(fixed + S / 2);
            const ty = alongU ? Math.floor(fixed + S / 2) : k;
            const i = (ty * S + tx) * 3;
            const pale = lum(px, i) > 195 && !isLeaf(px, i);
            if (pale && !was) ridges++;
            was = pale;
          }
        }
      }
      assert(ridges >= 5, `side ${face} shows only ${ridges} joints on its four canes`);
    }
  });

  test('leaves lie across the canes, hang over the edges, and keep off the colours', () => {
    const sides = paintedSides();
    const r = STICKER_FRACTION * S;
    let sidesWithLeaves = 0;
    let onEdges = 0;
    for (const { px, face } of sides) {
      let leaves = 0;
      let under = 0;
      for (let ty = 0; ty < S; ty++) {
        for (let tx = 0; tx < S; tx++) {
          const i = (ty * S + tx) * 3;
          if (!isLeaf(px, i)) continue;
          leaves++;
          if (Math.hypot(tx + 0.5 - S / 2, ty + 0.5 - S / 2) < r) under++;
          if (tx === 0 || ty === 0 || tx === S - 1 || ty === S - 1) onEdges++;
        }
      }
      assertEqual(under, 0, `side ${face} has leaf under its colour sticker`);
      if (leaves > 40) sidesWithLeaves++;
    }
    assert(sidesWithLeaves >= 5, `only ${sidesWithLeaves} sides have leaves on them`);
    assert(onEdges >= 24, `only ${onEdges} texels of leaf lie on an edge of the die: the leaves stop at the edges`);
  });

  test('the leaf is one leaf: slim, pointed, two-sided, and the same for the shell, the card and the air', () => {
    // Slim, widest in its lower half, drawn out to a point.
    let widest = 0;
    let widestAt = 0;
    for (let t = 0.02; t < 1; t += 0.02) {
      if (leafHalfWidth(t) > widest) {
        widest = leafHalfWidth(t);
        widestAt = t;
      }
    }
    assert(Math.abs(widest - LEAF_HALF_WIDTH) < 0.004, 'the leaf is not as wide as it says it is');
    assert(1 / (2 * widest) > 3, `the leaf is ${(1 / (2 * widest)).toFixed(1)} times as long as it is wide: not slim`);
    assert(widestAt > 0.25 && widestAt < 0.5, `the leaf is widest ${widestAt.toFixed(2)} of the way along`);
    assert(leafHalfWidth(0.95) < widest * 0.3, 'the leaf does not come to a point');
    // The colour never covers more or less than the shape, and its two halves differ.
    const px = [0, 0, 0];
    let lit = 0;
    let shade = 0;
    for (let y = -0.1; y < 1.02; y += 0.02) {
      for (let x = -0.2; x < 0.2; x += 0.01) {
        px[0] = px[1] = px[2] = 0;
        const painted = leafAt(x, y, 0.01, 1, px);
        assert(Math.abs(painted - leafCover(x, y, 0.01)) < 1e-9, 'the leaf and its shadow are not the same shape');
        if (painted > 0.99 && y > 0.2 && y < 0.6 && Math.abs(x) > 0.04 && Math.abs(x) < 0.08) {
          if (x > 0) lit += px[1];
          else shade += px[1];
        }
      }
    }
    assert(lit > shade * 1.25, 'the two halves of a leaf are the same green: a sliver, not a leaf');
    // The picture the flying leaves wear: leaf down the middle, nothing at the corners.
    const picture = leafPicture();
    const { width: w, height: h } = LEAF_PICTURE;
    assertEqual(picture.length, w * h * 4, 'the leaf picture is the wrong size');
    const alpha = (x: number, y: number) => picture[(y * w + x) * 4 + 3];
    assert(alpha(Math.floor(w / 2), Math.floor(h * 0.45)) === 255, 'the middle of the leaf picture is not leaf');
    for (const [x, y] of [[0, 0], [w - 1, 0], [0, h - 1], [w - 1, h - 1], [0, Math.floor(h / 2)], [w - 1, Math.floor(h / 2)]]) {
      assertEqual(alpha(x, y), 0, `the leaf picture is not clear at (${x}, ${y}): a leaf with a box round it`);
    }
  });
});

suite('bamboo dice · the effect', () => {
  test('leaves spin off behind a rolling die, and nothing comes off one at rest', () => {
    /*
      Leaves are let go at random moments with a random spin (9 to 15
      radians a second), so over 3,000 runs this 0.6 s caught fewer than
      two of them both ways up 19 times: a failure by luck about one run
      in 160 (seen on 14 Dec 2026). The roll is watched with a fixed run
      of random numbers now; the bar is the same.
    */
    const realRandom = Math.random;
    // mulberry32: a plain multiply-and-add run (tried first) came out
    // patterned enough to land on the unlucky case every time.
    let seed = 20261214;
    Math.random = () => {
      seed = (seed + 0x6d2b79f5) >>> 0;
      let t = seed;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    const fx = new DiceBamboo(1, null);
    const d = die(0, 0, true);
    d.y = 1.4;
    d.vx = 3;
    const turned = new Set<string>();
    try {
      fx.thrown();
      run(fx, [d], 0.6, 0, () => {
        d.x += d.vx * FRAME;
        for (const leaf of fx.leaves) if (leaf.mode === LEAF_FLYING) turned.add(`${fx.leaves.indexOf(leaf)}:${Math.sin(leaf.roll) > 0}`);
      });
    } finally {
      Math.random = realRandom;
    }
    const flying = seen(fx, LEAF_FLYING);
    assert(flying.length >= 2, `only ${flying.length} leaves in the air behind a rolling die`);
    assert(flying.length <= 8, `${flying.length} leaves in the air at once: the plan says a couple`);
    for (const leaf of flying) assert(leaf.x < d.x - HALF, `a leaf is ${(leaf.x - d.x).toFixed(2)} ahead of the back of the die it came off`);
    // Spinning: each has been seen both ways up.
    const both = fx.leaves.filter((_, k) => turned.has(`${k}:true`) && turned.has(`${k}:false`)).length;
    assert(both >= 2, 'the leaves in the air are not spinning');
    // And they fade away on their own.
    d.moving = false;
    d.vx = 0;
    run(fx, [d], B.shedSeconds * 1.2 + 0.05);
    assertEqual(seen(fx, LEAF_FLYING).length, 0, 'leaves are still in the air long after the die stopped');
    const still = new DiceBamboo(1, null);
    run(still, [die(0, 0, false)], 2);
    assertEqual(still.showing(), 0, 'a die at rest from a standing start is shedding');
    fx.dispose();
    still.dispose();
  });

  test('where it lands a handful of leaves is kicked up, from beside it and never as high as its top', () => {
    const fx = new DiceBamboo(1, null);
    const dice = [die(0, 0)];
    fx.thrown();
    // Straight down, with no leaves shed on the way: only the landing's own.
    dice[0].moving = true;
    dice[0].y = 2;
    fx.update(FRAME, 0, dice, 1000);
    for (const leaf of fx.leaves) leaf.mode = LEAF_IDLE;
    dice[0].y = HALF;
    fx.update(FRAME, 0, dice, 1000);
    const kicked = fx.leaves.filter((l) => l.mode === LEAF_FLYING);
    assertEqual(kicked.length, B.burstCount, 'the wrong number of leaves kicked up');
    for (const leaf of kicked) assert(Math.hypot(leaf.x, leaf.z) > CORNERS, 'a kicked-up leaf starts inside the outline of the die');
    let highest = 0;
    let furthest = 0;
    run(fx, dice, 0.9, 0, () => {
      for (const leaf of kicked) {
        if (leaf.mode !== LEAF_FLYING) continue;
        for (const p of ends(leaf)) highest = Math.max(highest, p.y);
        furthest = Math.max(furthest, Math.hypot(leaf.x, leaf.z));
        assert(Math.hypot(leaf.x, leaf.z) > HALF * 1.1, 'a kicked-up leaf came back in over the die');
      }
    });
    assert(highest < HALF * 2, `a kicked-up leaf reached ${highest.toFixed(2)}: as high as the top of a die`);
    assert(highest > 0.3, 'the leaves are not kicked up at all');
    assert(furthest > HALF * 2, 'the leaves do not fly out from the die');
    assertEqual(seen(fx, LEAF_FLYING).length, 0, 'kicked-up leaves are still there a second later');
    fx.dispose();
  });

  test('where it comes to rest a ring of leaves settles round it, flat on the floor, and then fades', () => {
    const fx = new DiceBamboo(1, null);
    const dice = [die(0.4, -1)];
    fx.thrown();
    dropOnto(fx, dice, 0.4, -1);
    assertEqual(fx.showing(LEAF_RING), 0, 'the ring is laid where the die first touches down, not where it stops');
    // It rolls on a little, and stops.
    for (let k = 0; k < 20; k++) {
      dice[0].x += 0.03;
      dice[0].vx = 1.8;
      fx.update(FRAME, 0, dice, 1000);
    }
    rest(dice);
    fx.update(FRAME, 0, dice, 1000);
    const ring = fx.leaves.filter((l) => l.mode === LEAF_RING);
    assertEqual(ring.length, B.ringCount, 'the wrong number of leaves in the ring');
    // They start beside the die, below its top.
    for (const leaf of ring) {
      assert(Math.hypot(leaf.x - dice[0].x, leaf.z - dice[0].z) > CORNERS, 'a leaf of the ring starts inside the outline of the die');
      assert(leaf.y + REACH < HALF * 2, 'a leaf of the ring starts as high as the top of the die');
    }
    let highest = 0;
    run(fx, dice, SETTLED, 0, () => {
      for (const leaf of ring) for (const p of ends(leaf)) highest = Math.max(highest, p.y);
    });
    assert(highest < HALF * 2, `a leaf of the ring was ${highest.toFixed(2)} up on its way down: as high as the top of the die`);
    // Settled: every one flat on the floor, outside the die, all the way round it.
    const bearings: number[] = [];
    const headings: number[] = [];
    for (const leaf of ring) {
      const away = Math.hypot(leaf.x - dice[0].x, leaf.z - dice[0].z);
      assert(away >= HALF * B.ringNear - 0.01 && away <= HALF * B.ringFar + 0.01, `a leaf of the ring lies ${away.toFixed(2)} from the die`);
      assert(leaf.y < 0.06, `a leaf of the ring is ${leaf.y.toFixed(2)} off the floor`);
      assert(Math.abs(leaf.mesh.rotation.x) < 0.02 && Math.abs(leaf.mesh.rotation.z) < 0.02, 'a leaf of the ring is not lying flat');
      assert(leaf.material.opacity > 0.95, 'a leaf of the ring is faint');
      bearings.push(Math.atan2(leaf.z - dice[0].z, leaf.x - dice[0].x));
      headings.push(leaf.mesh.rotation.y);
      // Lying roughly along the ring, not pointing at the die.
      const tipX = -Math.sin(leaf.mesh.rotation.y);
      const tipZ = -Math.cos(leaf.mesh.rotation.y);
      const radial = Math.abs(tipX * (leaf.x - dice[0].x) + tipZ * (leaf.z - dice[0].z)) / away;
      assert(radial < 0.7, 'a leaf of the ring points straight at the die: a sunburst, not a ring');
    }
    bearings.sort((a, b) => a - b);
    let gap = bearings[0] + Math.PI * 2 - bearings[bearings.length - 1];
    for (let k = 1; k < bearings.length; k++) gap = Math.max(gap, bearings[k] - bearings[k - 1]);
    assert(gap < (Math.PI * 2 * 2.2) / B.ringCount, `the ring has a gap of ${Math.round((gap * 180) / Math.PI)} degrees in it`);
    // Not a clock face: the leaves are not evenly spaced, the same size, or the same green.
    const steps = bearings.map((a, k) => (k === 0 ? gap : a - bearings[k - 1]));
    assert(Math.max(...steps) - Math.min(...steps) > 0.08, 'the ring is evenly spaced');
    assert(new Set(ring.map((l) => l.mesh.scale.x.toFixed(3))).size > 3, 'the leaves of the ring are all one size');
    assert(new Set(ring.map((l) => l.material.color.b.toFixed(3))).size > 3, 'the leaves of the ring are all one green');
    // It lies there a moment, then goes.
    run(fx, dice, B.ringHold * 0.8 - SETTLED + B.ringSettle * 0.75);
    assert(seen(fx, LEAF_RING).length === B.ringCount, 'the ring went before its time');
    run(fx, dice, B.ringHold * 0.35 + B.ringFade + B.ringSettle * 0.5 + 0.1);
    assertEqual(fx.showing(), 0, 'the ring is still on the floor long after');
    fx.dispose();
  });

  test('nothing over the top face once a die is down: not from above, and not from the battle camera', () => {
    // A die comes down beside one that is lying still, from every side
    // and at every distance, sliding as it lands; then it stops too.
    let leavesSeen = 0;
    let hidden = 0;
    for (let turn = 0; turn < 60; turn++) {
      const fx = new DiceBamboo(2, null);
      const still = die(0, 0, false);
      const dice = [die(9, 9, true), still];
      const bearing = (turn / 60) * Math.PI * 2 * 7;
      const away = 0.95 + (turn % 5) * 0.3;
      fx.thrown();
      // The other die has been lying there since before this throw.
      fx.update(FRAME, 0, [dice[0], { ...still, moving: true }], 1000);
      const check = () => {
        for (const leaf of fx.leaves) {
          if (leaf.mode === LEAF_IDLE) continue;
          for (const d of dice) {
            // Down on the floor, still sliding or stopped: from then on its top is kept clear.
            if (d.y - HALF > 0.1) continue;
            if (!hidesTheRoll(leaf, d)) continue;
            hidden++;
            assert(
              !leaf.mesh.visible || leaf.material.opacity <= 0.25,
              `a leaf at (${(leaf.x - d.x).toFixed(2)}, ${leaf.y.toFixed(2)}, ${(leaf.z - d.z).toFixed(2)}) from a die on the floor is drawn between its top and the camera`,
            );
          }
          if (leaf.mesh.visible && leaf.material.opacity > 0.25) leavesSeen++;
        }
      };
      // In from the camera's end of the board, over the die at rest or close by it.
      const x = Math.cos(bearing) * away;
      const z = Math.sin(bearing) * away;
      const d = dice[0];
      d.moving = true;
      for (let k = 0; k < 30; k++) {
        const u = k / 30;
        d.x = x * u + (1 - u) * (x + 0.4);
        d.z = z + (1 - u) * 2.6;
        d.y = HALF + 2.2 * (1 - u) * (1 - u) + 0.3 * (1 - u);
        d.vx = -0.8;
        d.vz = -5;
        d.vy = -4;
        fx.update(FRAME, 0, dice, 1000);
        check();
      }
      dropOnto(fx, dice, x, z, 0, 0, -1.5, check);
      run(fx, dice, 0.15, 0, check);
      rest(dice, 0);
      run(fx, dice, 1.2, 0, check);
      fx.dispose();
    }
    assert(leavesSeen > 5000, `only ${leavesSeen} leaves were ever looked at: this test is hardly testing anything`);
    assert(hidden > 30, `only ${hidden} times was a leaf between the camera and a die on the floor: this test is hardly testing anything`);
    note(`bamboo dice: ${hidden} times a leaf came between the camera and the top of a die on the floor, and was not drawn`);
  });

  test('the ring keeps to the floor: in from the walls, off the pit, and not under the other die', () => {
    // Against a wall, and in a corner.
    for (const [x, z] of [[HALF_W - HALF, 0], [-(HALF_W - HALF), 1], [HALF_W - HALF - 0.05, -(HALF_D - HALF)], [0, HALF_D - HALF]]) {
      const fx = new DiceBamboo(1, null);
      const dice = [die(x, z)];
      fx.thrown();
      dropOnto(fx, dice, x, z);
      rest(dice);
      let worst = Infinity;
      run(fx, dice, SETTLED + 0.3, 0, () => {
        for (const leaf of fx.leaves) {
          if (leaf.mode === LEAF_IDLE) continue;
          for (const p of ends(leaf)) worst = Math.min(worst, HALF_W - Math.abs(p.x), HALF_D - Math.abs(p.z));
        }
      });
      assert(worst > 0, `a leaf reaches ${(-worst).toFixed(2)} into a wall beside a die at (${x.toFixed(2)}, ${z.toFixed(2)})`);
      const ring = fx.leaves.filter((l) => l.mode === LEAF_RING);
      assert(ring.length >= 3, `a die at (${x.toFixed(2)}, ${z.toFixed(2)}) by a wall has only ${ring.length} leaves round it`);
      for (const leaf of ring) assert(Math.hypot(leaf.x - x, leaf.z - z) > HALF * 1.1, 'a leaf pushed in by a wall lies under its own die');
      fx.dispose();
    }
    // Beside the pit: none lies over it.
    const moat = { x: 0, z: 0 };
    const fx = new DiceBamboo(1, moat);
    const edge = MOAT.size / 2 + HALF + 0.05;
    // (Beside it up the board: across the board a die at the pit's edge is hard against a wall too.)
    const dice = [die(0.2, edge)];
    fx.thrown();
    dropOnto(fx, dice, 0.2, edge);
    rest(dice);
    run(fx, dice, SETTLED);
    const ring = fx.leaves.filter((l) => l.mode === LEAF_RING);
    assert(ring.length >= 3 && ring.length < B.ringCount, `${ring.length} leaves round a die at the edge of the pit`);
    for (const leaf of ring) {
      for (const p of ends(leaf)) assert(Math.abs(p.x - moat.x) > MOAT.size / 2 || Math.abs(p.z - moat.z) > MOAT.size / 2, 'a leaf of the ring lies out over the pit');
    }
    fx.dispose();
    // Beside the other die: none lies under it.
    const two = new DiceBamboo(2, null);
    const pair = [die(0, 0), die(1.0, 0.1, false)];
    two.thrown();
    two.update(FRAME, 0, [pair[0], { ...pair[1], moving: true }], 1000);
    dropOnto(two, pair, 0, 0);
    rest(pair);
    run(two, pair, SETTLED);
    for (const leaf of two.leaves.filter((l) => l.mode === LEAF_RING && l.die === 0)) {
      assert(Math.hypot(leaf.x - pair[1].x, leaf.z - pair[1].z) > HALF * 1.4, 'a leaf of one die lies under the other');
    }
    two.dispose();
  });

  test('a die that is slid and never leaves the floor still has its ring, once, where it stops', () => {
    const fx = new DiceBamboo(1, null);
    const dice = [die(-1, 0, true)];
    fx.thrown();
    for (let k = 0; k < 40; k++) {
      dice[0].x += 0.04;
      dice[0].vx = 2.4;
      fx.update(FRAME, 0, dice, 1000);
    }
    assertEqual(fx.showing(LEAF_RING), 0, 'a ring round a die that is still sliding');
    rest(dice);
    fx.update(FRAME, 0, dice, 1000);
    assertEqual(fx.showing(LEAF_RING), B.ringCount, 'no ring round a die that slid to a stop');
    run(fx, dice, 0.5);
    assertEqual(fx.showing(LEAF_RING), B.ringCount, 'a second ring was laid round a die that had not moved');
    // Knocked, it rests again: the old ring goes and a new one settles.
    dice[0].moving = true;
    dice[0].vx = 1;
    for (let k = 0; k < 10; k++) {
      dice[0].x += 0.02;
      fx.update(FRAME, 0, dice, 1000);
    }
    rest(dice);
    fx.update(FRAME, 0, dice, 1000);
    run(fx, dice, 0.4);
    assertEqual(seen(fx, LEAF_RING).length, B.ringCount, 'the old ring was left lying when the die moved on');
    fx.dispose();
  });

  test('the next throw clears the floor', () => {
    const fx = new DiceBamboo(1, null);
    const dice = [die(0, 0)];
    fx.thrown();
    dropOnto(fx, dice, 0, 0);
    rest(dice);
    run(fx, dice, SETTLED);
    assertEqual(seen(fx, LEAF_RING).length, B.ringCount, 'no ring to clear');
    fx.thrown();
    dice[0] = die(0, 3, false);
    dice[0].y = 1.5;
    run(fx, dice, 0.4);
    assertEqual(fx.showing(LEAF_RING), 0, 'the last roll\'s ring is still on the floor after the next throw');
    fx.dispose();
  });

  test('in the pit it goes quiet, and the next throw starts it again', () => {
    const fx = new DiceBamboo(1, null);
    fx.sank(0, 1, -1);
    const afloat = fx.leaves.filter((l) => l.mode === LEAF_AFLOAT);
    assertEqual(afloat.length, B.farewell, 'the wrong number of leaves left floating');
    for (const leaf of afloat) assert(leaf.y > 0 && leaf.y < 0.1, 'a floating leaf is not on the surface');
    const sunk = die(1, -1, true);
    sunk.y = -0.3;
    sunk.vy = -1.6;
    run(fx, [sunk], 0.6);
    assertEqual(fx.showing(LEAF_FLYING) + fx.showing(LEAF_RING), 0, 'a sunk die is still shedding');
    run(fx, [sunk], 1);
    assertEqual(fx.showing(), 0, 'the floating leaves never go');
    fx.sank(0, 1, -1);
    assertEqual(fx.showing(), 0, 'a die already under sinks twice');
    fx.fishedOut(0);
    fx.thrown();
    const d = die(1, -1, true);
    d.y = 1.2;
    d.vz = -3;
    run(fx, [d], 0.5);
    assert(fx.showing(LEAF_FLYING) > 0, 'thrown again, it stays quiet');
    assertEqual((fx as DieEffect).heldAt(0), null, 'the die is being held in the pit: only the ice does that');
    fx.dispose();
  });

  test('the leaves are a fixed handful, the picture is painted once, and all of it is freed', () => {
    resetLeafPictureForTests();
    const before = leafPicturesPaintedForTests();
    const fx = new DiceBamboo(2, null);
    const dice = [die(-1, 0, true), die(1, 0, true)];
    for (let n = 0; n < 40; n++) {
      fx.thrown();
      dropOnto(fx, dice, -1, 0, 0, 2, 1);
      dropOnto(fx, dice, 1, 0, 1, -2, 1);
      rest(dice, 0);
      rest(dice, 1);
      run(fx, dice, 0.1);
    }
    assertEqual(fx.leaves.length, B.leaves, 'the leaves are not the number tuning.ts gives');
    assertEqual(fx.group.children.length, B.leaves, 'something was added to the scene while the dice rolled');
    assert(B.leaves >= 2 * (B.ringCount + B.burstCount), 'too few leaves for two dice to land and come to rest together');
    const again = new DiceBamboo(2, null);
    assertEqual(leafPicturesPaintedForTests() - before, 1, 'the leaf picture is painted again for every board');
    let freed = 0;
    for (const leaf of fx.leaves) leaf.material.addEventListener('dispose', () => freed++);
    fx.dispose();
    again.dispose();
    assertEqual(freed, B.leaves, 'a leaf\'s material is not freed with the effect');
  });

  test('the camera leans no further than the effect allows for, on any screen', () => {
    /*
      The rule that hides a leaf between the camera and a resting die's
      top is worked from two numbers in the effect: how far the camera's
      line of sight leans toward itself, and to either side, for each
      unit of height. The effect may not read the camera, so they are
      typed there. This holds them against cameraFit.ts: for a die lying
      anywhere on the board, on every shape of screen.
    */
    let fore = 0;
    let side = 0;
    let nearest = Infinity;
    for (const aspect of [393 / 852, 375 / 667, 820 / 1180, 1, 1180 / 820]) {
      for (const fit of [fitCamera, menuCamera]) {
        const camera = new THREE.PerspectiveCamera(45, aspect, 0.1, 100);
        fit(camera, aspect);
        const up = camera.position.y - HALF * 2;
        for (const x of [-(HALF_W - HALF), 0, HALF_W - HALF]) {
          for (const z of [-(HALF_D - HALF), 0, HALF_D - HALF]) {
            fore = Math.max(fore, (camera.position.z - z) / up);
            nearest = Math.min(nearest, (camera.position.z - z) / up);
            side = Math.max(side, Math.abs(camera.position.x - x) / up);
          }
        }
      }
    }
    assert(nearest >= 0, 'the camera stands over the board, not beyond its near end: the rule takes every line of sight to lean away from +z');
    assert(fore <= LEAN_FORE, `the camera leans ${fore.toFixed(2)} toward itself at the far end of the board and the effect allows for ${LEAN_FORE}`);
    assert(side <= LEAN_SIDE, `the camera leans ${side.toFixed(2)} sideways at a wall and the effect allows for ${LEAN_SIDE}`);
  });
});
