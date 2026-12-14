import { readFileSync } from 'node:fs';
import { assert, assertEqual, note, suite, test } from './harness';
import { PRISONER_COLORS } from '../src/game/colors';
import { DICE_SKINS, LADDER_SKINS, PASS_SKINS, skinById, STORE_SKINS } from '../src/game/diceSkins';
import { BLURB_MAX, DIE_BLURBS } from '../src/game/itemBlurbs';
import { cardSquare, dieFacePixels, FACE_FRAMES, PatternId, scatterStickers, shellSampler, STICKER_FRACTION } from '../src/dice/patterns';
import { CACTUS_FLOWER, CACTUS_RIBS, cactusFlowerReach, cactusRibAt } from '../src/dice/paintCactus';
import { CHECK, CHECK_SWAY, checkerAt } from '../src/dice/paintCheckered';
import { DALMATIAN_FRECKLES, DALMATIAN_SEEDS, DALMATIAN_SPOTS, dalmatianSpotSize } from '../src/dice/paintDalmatian';
import { LADYBUG_COLLAR, LADYBUG_HEAD, LADYBUG_SPOTS, ladybugSplit } from '../src/dice/paintLadybug';
import { pandaCornerIsBlack, pandaFaceAt, pandaFaces, pandaSprigs } from '../src/dice/paintPanda';

/*
  Five coin-shop dice, 14 Dec 2026 (David: "Make another 10 dice and 4
  arenas for the shop"): Ladybug, Dalmatian, Panda, Cactus and Checkered
  Flag. Painted dice with no effect, each a painter in its own file,
  which the game's own color test (it reads patterns.ts) cannot see: so
  the color rule is held here, with what makes each die the thing it is
  named.
*/

const IDS = ['ladybug', 'dalmatian', 'panda', 'cactus', 'checkered'] as const;
const FILES = ['shopPaintKit', 'paintLadybug', 'paintDalmatian', 'paintPanda', 'paintCactus', 'paintCheckered'];
const H = 32;
const S = 64;

const toLab = (hex: string): number[] => {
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
/** How far a color is from the nearest face, and which face that is. */
function nearestFace(hex: string): { d: number; name: string } {
  const a = toLab(hex);
  let best = { d: Infinity, name: '' };
  for (const face of PRISONER_COLORS) {
    const b = toLab(face.hex);
    const d = Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
    if (d < best.d) best = { d, name: face.label };
  }
  return best;
}

/** One side of a die as rows of [r, g, b]. */
function side(id: string, face: number): number[] {
  const skin = skinById(id);
  return dieFacePixels(skin.pattern as Exclude<PatternId, 'plain'>, skin.body, skin.body, face);
}
/** The share of a side's texels OUTSIDE the sticker's ring that `is` is true of. */
function shareOutside(px: number[], is: (r: number, g: number, b: number) => boolean): number {
  let hit = 0;
  let all = 0;
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    if (Math.hypot(x - 31.5, y - 31.5) < STICKER_FRACTION * S * 1.22) continue;
    all++;
    const i = (y * S + x) * 3;
    if (is(px[i], px[i + 1], px[i + 2])) hit++;
  }
  return hit / all;
}
const dark = (r: number, g: number, b: number) => r + g + b < 180;
const hexOf = (r: number, g: number, b: number) => `#${[r, g, b].map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`;
/** All ten of the shop dice of 14 Dec 2026: these five and the five of shopDiceB.test.ts. */
const ALL_TEN = [...IDS, 'sprinkles', 'popcorn', 'sushi', 'patchwork', 'treasuremap'];

suite('shop dice A · five new dice for the coin shelf', () => {
  test('each is bought with coins, and no other way', () => {
    const prices = new Set<number>();
    for (const id of IDS) {
      const skin = skinById(id);
      assertEqual(skin.id, id, `${id} is not a skin`);
      assert(STORE_SKINS.includes(skin), `${id} is not on the Store shelf`);
      assert(!LADDER_SKINS.includes(skin) && !PASS_SKINS.includes(skin), `${id} is on the ladder or the pass`);
      assert(skin.effect === undefined, `${id} has an effect: these are painted dice`);
      // On the raised scale of 14 Dec 2026 (they were built at 345 to 990).
      assert(skin.price! >= 450 && skin.price! <= 1500, `${id} costs ${skin.price}`);
      assert(DICE_SKINS.filter((s) => s.price === skin.price).length === 1, `${id} shares its price of ${skin.price} with another die`);
      prices.add(skin.price!);
      assert(!!DIE_BLURBS[id] && DIE_BLURBS[id].length <= BLURB_MAX, `${id} has no blurb, or a long one`);
    }
    assertEqual(prices.size, IDS.length, 'two of the five cost the same');
  });

  test('no color any of them paints is near a face, and each shell is clear of all six', () => {
    let closest = { d: Infinity, label: '' };
    for (const file of FILES) {
      const source = readFileSync(`src/dice/${file}.ts`, 'utf8');
      const hexes = source.match(/#[0-9a-fA-F]{6}\b/g) ?? [];
      assert(file === 'shopPaintKit' || hexes.length >= 7, `${file} names only ${hexes.length} colors`);
      for (const hex of hexes) {
        const near = nearestFace(hex);
        assert(near.d > 12, `${file} paints ${hex}, ${near.d.toFixed(1)} from the ${near.name} face`);
        if (near.d < closest.d) closest = { d: near.d, label: `${file} ${hex} is ${near.d.toFixed(1)} from ${near.name}` };
      }
    }
    note(`closest painted color: ${closest.label}`);
    for (const id of IDS) {
      const near = nearestFace(skinById(id).body);
      assert(near.d > 28, `${id}'s shell is ${near.d.toFixed(1)} from the ${near.name} face`);
      note(`${id} shell ${skinById(id).body}: ${near.d.toFixed(1)} from ${near.name}`);
    }
  });

  test('every texel each of the five paints, mixed or not, keeps off all six faces', () => {
    /*
      Two safe colors can blend to an unsafe one. The first Ladybug named
      no red nearer than 17 to the Red face and PAINTED one 7 from it:
      its lit red over its deep red, its pink glint over a dark rim, are
      duller, bluer reds, which is what the Red face is. So the painted
      die is measured, all six sides. The bar is the rule's own 12 with
      room; the Ladybug's nearest are the one-texel rims where red meets
      black, and a red cannot get to black without passing 17.
    */
    for (const id of IDS) {
      let tightest = { d: Infinity, name: '' };
      let under20 = 0;
      const seen = new Map<number, number>();
      for (let f = 0; f < 6; f++) {
        const px = side(id, f);
        for (let i = 0; i < px.length; i += 3) {
          const key = (px[i] << 16) | (px[i + 1] << 8) | px[i + 2];
          let d = seen.get(key);
          if (d === undefined) {
            const near = nearestFace(hexOf(px[i], px[i + 1], px[i + 2]));
            d = near.d;
            seen.set(key, d);
            if (d < tightest.d) tightest = near;
          }
          if (d < 20) under20++;
        }
      }
      assert(tightest.d > 15, `a texel of ${id} comes within ΔLab ${tightest.d.toFixed(1)} of the ${tightest.name} face`);
      assert(under20 < 6 * S * S * 0.04, `${under20} texels of ${id} are within 20 of a face: that is an area, not a rim`);
      note(`${id}: the nearest painted texel to a face is ΔLab ${tightest.d.toFixed(1)} from ${tightest.name}; ${under20} of ${6 * S * S} texels within 20`);
    }
  });

  test('no name or blurb of the ten says "die", and every blurb fits', () => {
    // David, 14 Dec 2026: one of them is "a dice". Nothing a player reads says "die".
    for (const id of ALL_TEN) {
      const skin = skinById(id);
      assertEqual(skin.id, id, `${id} is not a skin`);
      const blurb = DIE_BLURBS[id] ?? '';
      assert(blurb.length > 0 && blurb.length <= 44, `${id}'s blurb is ${blurb.length} characters`);
      for (const text of [skin.name, blurb]) assert(!/\bdie\b/i.test(text), `"${text}" says "die"`);
    }
  });

  test('the ten are priced apart, and the plainer ones are the cheaper', () => {
    const price = (id: string) => skinById(id).price!;
    assertEqual(new Set(ALL_TEN.map(price)).size, 10, 'two of the ten cost the same');
    // Spots and checks are a pattern; a quilt, a bug and a cactus are a picture; a panda, sushi and a map are many pictures.
    const tiers = [['dalmatian', 'checkered'], ['patchwork', 'ladybug', 'popcorn', 'cactus', 'sprinkles'], ['panda', 'sushi', 'treasuremap']];
    for (let t = 0; t + 1 < tiers.length; t++) {
      assert(Math.max(...tiers[t].map(price)) < Math.min(...tiers[t + 1].map(price)), `a die of tier ${t + 1} costs as much as one of tier ${t + 2}`);
    }
    // And it is not the Cow at the Cow's price: more spots, a collar, a little more.
    assert(price('dalmatian') > skinById('cow').price!, 'the Dalmatian costs no more than the Cow');
  });

  test('every shelf card has a picture in its middle, where the die has only a plain plate', () => {
    for (const id of IDS) {
      const skin = skinById(id);
      const pattern = skin.pattern as Exclude<PatternId, 'plain'>;
      const shell = shellSampler(pattern, skin.body, skin.body);
      const card = cardSquare(pattern, shell, false);
      assertEqual(card.size, S, `${id}'s card is not 64 pixels`);
      const seen = (texel: (x: number, y: number) => number[]) => {
        const colors = new Set<string>();
        for (let y = 20; y < 44; y++) for (let x = 20; x < 44; x++) colors.add(texel(x, y).map((v) => Math.round(v / 24)).join());
        return colors.size;
      };
      assert(seen(shell) <= 2, `${id} paints a design under its sticker`);
      assert(seen(card.texel) >= 5, `${id}'s card has nothing in its middle (${seen(card.texel)} colors)`);
      // Outside the ring the card IS the die's front side.
      for (const [x, y] of [[2, 2], [61, 3], [4, 60], [60, 60], [31, 1]]) {
        assertEqual(card.texel(x, y).join(), shell(x, y).join(), `${id}'s card is not its die at ${x}, ${y}`);
      }
    }
  });

  test('all five are black, white, red or green enough to stand on a pale floor', () => {
    // A white-bodied die needs strong ink or it vanishes on the castle's flagstones.
    for (const id of ['dalmatian', 'panda', 'checkered']) {
      for (let face = 0; face < 6; face++) {
        const share = shareOutside(side(id, face), dark);
        assert(share > 0.13, `${id} side ${face} is only ${(share * 100).toFixed(0)}% dark`);
      }
    }
  });
});

suite('shop dice A · Ladybug', () => {
  test('the spots are the same on both wings', () => {
    assertEqual(LADYBUG_SPOTS.length, 7 + 9, 'seven corners and nine edges');
    for (const spot of LADYBUG_SPOTS) {
      const twin = LADYBUG_SPOTS.find((o) => o.at[0] === spot.at[1] && o.at[1] === spot.at[0] && o.at[2] === spot.at[2]);
      assert(twin !== undefined && twin.r === spot.r, `the spot at ${spot.at.join()} has no twin on the other wing`);
      assert(Math.hypot(spot.at[0] - H, spot.at[1] - H, spot.at[2] - H) > LADYBUG_HEAD + spot.r, `the spot at ${spot.at.join()} is on the head`);
    }
  });

  test('the head is black with white cheeks, the wings are red with black spots, and the split is dark', () => {
    const skin = skinById('ladybug');
    const shell = shellSampler('ladybug', skin.body, skin.body);
    // The front side, +Z: sheet x 0..63 is the die's x, sheet y is its y. The head is its top right corner.
    const at = (x: number, y: number) => shell(x + 31.5, y + 31.5);
    const corner = at(29, 29);
    assert(corner[0] < 90 && corner[1] < 90, `the head corner is ${corner.join()}, not black`);
    const cheek = at(25, 13);
    assert(cheek[0] > 200 && cheek[1] > 200 && cheek[2] > 190, `no white cheek on the front (${cheek.join()})`);
    const wing = at(-28, 12);
    assert(wing[0] > 150 && wing[1] < 110 && wing[2] < 110, `the wing is ${wing.join()}, not red`);
    const spot = at(-31, 4);
    assert(spot[0] < 90, `no spot on the middle of the front's left edge (${spot.join()})`);
    assertEqual(ladybugSplit([-26, -26, H]), 0, 'the split does not run down the front diagonal');
    const split = at(-26, -26);
    assert(split[0] < 80, `the split is ${split.join()}, not dark`);
  });

  test('the Red sticker sits in a broad black collar on every side, never against the red', () => {
    // A red die carrying a Red sticker: for four texels outside the sticker, on every side, nothing but black.
    const red = toLab(PRISONER_COLORS[0].hex);
    assert(LADYBUG_COLLAR * STICKER_FRACTION * S >= 4, 'the collar is under four texels wide');
    for (let face = 0; face < 6; face++) {
      const px = side('ladybug', face);
      let nearest = Infinity;
      for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
        const d = Math.hypot(x - 31.5, y - 31.5);
        if (d < STICKER_FRACTION * S || d > STICKER_FRACTION * S + 4) continue;
        const i = (y * S + x) * 3;
        const lab = toLab(hexOf(px[i], px[i + 1], px[i + 2]));
        nearest = Math.min(nearest, Math.hypot(lab[0] - red[0], lab[1] - red[1], lab[2] - red[2]));
      }
      assert(nearest > 60, `side ${face}: paint within four texels of the sticker is only ΔLab ${nearest.toFixed(0)} from Red`);
    }
  });

  test('every side has spots, and red to see them on', () => {
    for (let face = 0; face < 6; face++) {
      const px = side('ladybug', face);
      const black = shareOutside(px, dark);
      const red = shareOutside(px, (r, g, b) => r > 150 && g < 120 && b < 120);
      assert(black > 0.15 && black < 0.62, `side ${face} is ${(black * 100).toFixed(0)}% black`);
      assert(red > 0.3, `side ${face} is only ${(red * 100).toFixed(0)}% red`);
    }
  });
});

suite('shop dice A · Dalmatian', () => {
  test('many small spots, no two alike: not the Cow', () => {
    assert(DALMATIAN_SPOTS >= 7 && DALMATIAN_FRECKLES >= 5, 'too few spots for a Dalmatian');
    const sizes = new Set<string>();
    for (let i = 0; i < 20; i++) {
      const [long, wide] = dalmatianSpotSize(i / 20);
      assert(long <= 6.5 && wide <= long && wide >= long * 0.6, `a spot of ${long.toFixed(1)} by ${wide.toFixed(1)}`);
      sizes.add(`${long.toFixed(1)}x${wide.toFixed(1)}`);
    }
    assert(sizes.size >= 18, 'the spots are all one size');
    // The Cow is a quarter to a half black in a few big patches; this is spotted, and mostly white.
    for (let face = 0; face < 6; face++) {
      const black = shareOutside(side('dalmatian', face), dark);
      assert(black > 0.13 && black < 0.4, `side ${face} is ${(black * 100).toFixed(0)}% black`);
    }
  });

  test('no flat spot is dealt within its own reach of a corner, where it would be cut', () => {
    // A drawing folded over a corner loses the quarter beyond both edges: a seam. The corners have balls of black instead.
    const spots = scatterStickers(DALMATIAN_SEEDS[0], DALMATIAN_SPOTS, 9.2, 10.5, 3.5, 9.6);
    assertEqual(spots.length, 6 * DALMATIAN_SPOTS, 'a side was dealt short');
    for (const s of spots) {
      const [long] = dalmatianSpotSize(s.h);
      assert(Math.hypot(H - Math.abs(s.u), H - Math.abs(s.v)) > long + 2.4, 'a spot reaches a corner of the die');
    }
    // Every corner has its own spot, whole on all three sides.
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1]) {
      const F = FACE_FRAMES.findIndex((G) => G.n[0] === sx);
      const px = side('dalmatian', F);
      const G = FACE_FRAMES[F];
      const u = Math.round(31.5 + (G.u[1] * sy + G.u[2] * sz) * 29.5);
      const v = Math.round(31.5 + (G.v[1] * sy + G.v[2] * sz) * 29.5);
      const i = (v * S + u) * 3;
      assert(dark(px[i], px[i + 1], px[i + 2]), `no spot on the corner ${sx}, ${sy}, ${sz}`);
    }
  });

  test('each side carries at least eight separate spots', () => {
    for (let face = 0; face < 6; face++) {
      const px = side('dalmatian', face);
      const seen = new Uint8Array(S * S);
      const isDark = (x: number, y: number) => {
        if (Math.hypot(x - 31.5, y - 31.5) < STICKER_FRACTION * S * 1.22) return false;
        const i = (y * S + x) * 3;
        return dark(px[i], px[i + 1], px[i + 2]);
      };
      let blobs = 0;
      for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
        if (seen[y * S + x] || !isDark(x, y)) continue;
        blobs++;
        const stack = [[x, y]];
        seen[y * S + x] = 1;
        while (stack.length) {
          const [cx, cy] = stack.pop()!;
          for (const [nx, ny] of [[cx + 1, cy], [cx - 1, cy], [cx, cy + 1], [cx, cy - 1]]) {
            if (nx < 0 || ny < 0 || nx >= S || ny >= S || seen[ny * S + nx] || !isDark(nx, ny)) continue;
            seen[ny * S + nx] = 1;
            stack.push([nx, ny]);
          }
        }
      }
      assert(blobs >= 8, `side ${face} has only ${blobs} spots`);
    }
  });
});

suite('shop dice A · Panda', () => {
  test('every edge joins a black corner to a white one, so every side has both', () => {
    const signs = [-1, 1];
    for (const x of signs) for (const y of signs) for (const z of signs) {
      const here = pandaCornerIsBlack(x, y, z);
      assert(pandaCornerIsBlack(-x, y, z) !== here && pandaCornerIsBlack(x, -y, z) !== here && pandaCornerIsBlack(x, y, -z) !== here, 'two corners of one color share an edge');
    }
  });

  test('twelve faces, two on one diagonal of every side, and a sprig on every edge', () => {
    const faces = pandaFaces(FACE_FRAMES);
    assertEqual(faces.length, 12, 'faces');
    for (let f = 0; f < 6; f++) {
      const mine = faces.filter((p) => p.face === f);
      assertEqual(mine.length, 2, `side ${f}`);
      assert(mine[0].u === -mine[1].u && mine[0].v === -mine[1].v, `side ${f}'s two faces are not on a diagonal`);
    }
    assertEqual(pandaSprigs(FACE_FRAMES).length, 12, 'sprigs');
  });

  test('a face is a white head with black ears, two black eye patches and a nose', () => {
    assert(pandaFaceAt(0, 2.6).head === 1 && pandaFaceAt(0, 2.6).black === 0, 'the forehead is not white');
    for (const side of [-1, 1]) {
      assert(pandaFaceAt(side * 3.05, 0.4).black > 0.9, 'no eye patch');
      const ear = pandaFaceAt(side * 6.6, 6.4);
      assert(ear.black > 0.9 && ear.head === 0, 'no ear outside the head');
    }
    assert(pandaFaceAt(0, -2.5).black > 0.9, 'no nose');
    assert(pandaFaceAt(0, -9).head === 0 && pandaFaceAt(0, -9).black === 0, 'something below the chin');
    // The same face twice the size, for the shelf card.
    assert(pandaFaceAt(6.1, 0.8, 2).black > 0.9, 'the card face has no eye patch');
  });

  test('on the die, the white corners have faces and the others black fur', () => {
    for (let face = 0; face < 6; face++) {
      const px = side('panda', face);
      const F = FACE_FRAMES[face];
      for (const su of [-1, 1]) for (const sv of [-1, 1]) {
        const c = [0, 1, 2].map((i) => F.n[i] + su * F.u[i] + sv * F.v[i]);
        // The texel 4 in from the corner along both edges.
        const x = su > 0 ? 59 : 4;
        const y = sv > 0 ? 59 : 4;
        const i = (y * S + x) * 3;
        const isDark = dark(px[i], px[i + 1], px[i + 2]);
        assertEqual(isDark, pandaCornerIsBlack(c[0], c[1], c[2]), `side ${face}, corner ${su}, ${sv}`);
      }
    }
  });
});

suite('shop dice A · Cactus', () => {
  test('twelve ribs go round, each one rib on both sides of an edge', () => {
    const ribs = new Set<number>();
    for (let k = 0; k < 360; k++) {
      const a = (k / 360) * Math.PI * 2;
      // A ring round the middle of the cactus, square to the line from crown to foot.
      const P = [Math.cos(a) * 0.7071 + Math.sin(a) * 0.4082, -Math.cos(a) * 0.7071 + Math.sin(a) * 0.4082, -Math.sin(a) * 0.8165].map((v) => v * 30);
      ribs.add(cactusRibAt(P).rib);
    }
    assertEqual(ribs.size, CACTUS_RIBS, 'ribs');
    // A point on an edge is one point: both sides read the same rib there. And a ridge runs down each edge from a flower.
    for (const t of [-20, 0, 20]) {
      const onEdge = cactusRibAt([H, H, t]);
      assert(Math.abs(onEdge.across - 0.5) < 0.02, `the edge from the crown is not a ridge (${onEdge.across.toFixed(2)} across)`);
    }
  });

  test('a pink flower on the crown and on the foot, ribs of green between, cream spines on them', () => {
    assertEqual(cactusFlowerReach([H, H, H]), 0, 'the crown');
    assertEqual(cactusFlowerReach([-H, -H, -H]), 0, 'the foot');
    const skin = skinById('cactus');
    const shell = shellSampler('cactus', skin.body, skin.body);
    const at = (x: number, y: number) => shell(x + 31.5, y + 31.5);
    const petal = at(31 - CACTUS_FLOWER * 0.45, 31 - CACTUS_FLOWER * 0.45);
    assert(petal[0] > 150 && petal[0] > petal[1] * 1.4 && petal[2] > petal[1], `the crown's corner of the front is ${petal.join()}, not pink`);
    for (let face = 0; face < 6; face++) {
      const px = side('cactus', face);
      const green = shareOutside(px, (r, g, b) => g > r * 1.15 && g > b * 1.15);
      const pink = shareOutside(px, (r, g, b) => r > 170 && b > g * 1.2 && r > g * 1.4);
      const spine = shareOutside(px, (r, g, b) => r > 200 && g > 195 && b > 150);
      assert(green > 0.6, `side ${face} is only ${(green * 100).toFixed(0)}% green`);
      assert(pink > 0.02, `side ${face} has no flower (${(pink * 100).toFixed(1)}% pink)`);
      assert(spine > 0.012, `side ${face} has no spines (${(spine * 100).toFixed(1)}%)`);
    }
  });
});

suite('shop dice A · Checkered Flag', () => {
  test('black and white in equal measure, on every side', () => {
    for (let face = 0; face < 6; face++) {
      const px = side('checkered', face);
      const black = shareOutside(px, (r, g, b) => r + g + b < 300);
      assert(black > 0.35 && black < 0.65, `side ${face} is ${(black * 100).toFixed(0)}% black`);
    }
  });

  test('a check that reaches an edge carries on over it', () => {
    // Just either side of the edge between the front (+Z) and the right (+X), all the way along it.
    let same = 0;
    let all = 0;
    for (let y = -30; y <= 30; y += 2) {
      const front = checkerAt([H - 1.5, y, H]);
      const right = checkerAt([H, y, H - 1.5]);
      if (Math.abs(front) < 0.9 || Math.abs(right) < 0.9) continue; // on a cut
      all++;
      if (Math.sign(front) === Math.sign(right)) same++;
    }
    assert(all > 15 && same === all, `${all - same} of ${all} checks change color at the edge`);
  });

  test('the flag is waving: the cuts between checks sway', () => {
    assert(CHECK === 16 && CHECK_SWAY > 2 && CHECK_SWAY < CHECK / 4, 'four checks to a side, and a sway that never folds a check over');
    // Follow one cut across the front and see that it does not stay on one line.
    const cuts: number[] = [];
    for (let x = -30; x <= 30; x += 4) {
      for (let y = 0; y < 16; y += 0.25) {
        if (Math.sign(checkerAt([x, y, H])) !== Math.sign(checkerAt([x, y + 0.25, H]))) {
          cuts.push(y);
          break;
        }
      }
    }
    assert(cuts.length >= 12, 'lost the cut');
    const swing = Math.max(...cuts) - Math.min(...cuts);
    assert(swing > 2.5, `the cut only moves ${swing.toFixed(1)} texels: the flag is flat`);
  });
});
