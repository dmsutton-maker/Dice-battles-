import { readFileSync } from 'node:fs';
import { assert, assertEqual, note, suite, test } from './harness';
import { PRISONER_COLORS } from '../src/game/colors';
import { DICE_SKINS, LADDER_SKINS, PASS_SKINS, skinById, STORE_SKINS } from '../src/game/diceSkins';
import { BLURB_MAX, DIE_BLURBS } from '../src/game/itemBlurbs';
import { cardSquare, dieFacePixels, FACE_FRAMES, PatternId, scatterStickers, shellSampler, STICKER_FRACTION } from '../src/dice/patterns';
import { CACTUS_FLOWER, CACTUS_RIBS, cactusFlowerReach, cactusRibAt } from '../src/dice/paintCactus';
import { CHECK, CHECK_SWAY, checkerAt } from '../src/dice/paintCheckered';
import { DALMATIAN_FRECKLES, DALMATIAN_SEEDS, DALMATIAN_SPOTS, dalmatianSpotSize } from '../src/dice/paintDalmatian';
import { LADYBUG_RING, LADYBUG_SIDES, ladybugCovers, ladybugOn, ladybugShell } from '../src/dice/paintLadybug';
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
  /*
    Repainted on 15 Dec 2026. The first Ladybug was one red shell wrapped
    round the cube; David found those drawings "Too flat and cartoony",
    chose "on a leaf option" from four sketches, and had said of the
    Fireworks "make sure not every side is the same". So: a leaf with
    veins and dew, ladybugs walking on it, and six sides laid out six
    ways. David, of that leaf: "make the ladybug dice look higher
    quality", so it was drawn again with fewer, bigger, cleaner
    ladybugs (one or two a side, no legs a texel thick), a smooth
    leaf with no saw-toothed frame, and clear beads of dew. A texel (x, y) of a side is the point (x - 31.5, y - 31.5) of
    it, row 0 at the bottom.
  */
  const RADIUS = STICKER_FRACTION * S;
  const RING_OUT = RADIUS * (1.02 + LADYBUG_RING);
  const sides = [0, 1, 2, 3, 4, 5].map((f) => side('ladybug', f));
  const at = (px: number[], x: number, y: number) => [px[(y * S + x) * 3], px[(y * S + x) * 3 + 1], px[(y * S + x) * 3 + 2]];
  const labOf = (c: number[]) => toLab(hexOf(c[0], c[1], c[2]));
  const gap = (a: number[], b: number[]) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  const GREEN = toLab(PRISONER_COLORS.find((c) => c.label === 'Green')!.hex);
  const RED = toLab(PRISONER_COLORS.find((c) => c.label === 'Red')!.hex);
  const scarlet = (c: number[]) => c[0] > 150 && c[1] < 110 && c[2] < 90;
  /** Every point a drawing covers, in its side's frame, from its own. */
  const cast = (b: { u: number; v: number; heading: number }, covers: (lx: number, ly: number) => boolean): [number, number][] => {
    const rot = b.heading - Math.PI / 2;
    const out: [number, number][] = [];
    for (let ly = -20; ly <= 20; ly += 0.25) for (let lx = -16; lx <= 16; lx += 0.25) {
      if (covers(lx, ly)) out.push([b.u + lx * Math.cos(rot) - ly * Math.sin(rot), b.v + lx * Math.sin(rot) + ly * Math.cos(rot)]);
    }
    return out;
  };

  test('six sides, six layouts: one or two big ladybugs, no two sides the same number going the same ways', () => {
    assertEqual(LADYBUG_SIDES.length, 6, 'sides');
    const counts = LADYBUG_SIDES.map((sd) => sd.bugs.length);
    // Few and big: at 64 texels a side, a third or fourth ladybug is drawn too small to be anything but noise.
    assertEqual([...counts].sort().join(), '1,1,1,2,2,2', 'how many ladybugs the six sides carry');
    assert(new Set(LADYBUG_SIDES.map((sd) => `${sd.bugs.length}/${sd.dew.length}`)).size === 6, 'two sides carry the same number of ladybugs AND of drops');
    assert(new Set(LADYBUG_SIDES.map((sd) => sd.rib.join())).size === 6 && new Set(LADYBUG_SIDES.map((sd) => sd.every)).size === 6, 'two sides have the same veins');
    // The ladybugs head every way: no two of the nine the same way, and some toward their corner, some in toward the sticker.
    const headings = new Set(LADYBUG_SIDES.flatMap((sd) => sd.bugs.map((b) => Math.round((((b.heading * 180) / Math.PI) % 360 + 360) % 360))));
    assertEqual(headings.size, 9, 'two ladybugs head the same way');
    const outward = LADYBUG_SIDES.flatMap((sd) => sd.bugs.map((b) => Math.cos(b.heading) * b.u + Math.sin(b.heading) * b.v > 0));
    assert(outward.some((o) => o) && outward.some((o) => !o), 'every ladybug heads the same way relative to its corner');
    assert(LADYBUG_SIDES.some((sd) => sd.dew.length === 0) && LADYBUG_SIDES.some((sd) => sd.dew.length >= 4), 'no side without dew, or none with a scatter of it');
    note(`ladybugs per side ${counts.join(', ')}; drops ${LADYBUG_SIDES.map((sd) => sd.dew.length).join(', ')}; ${headings.size} headings`);
  });

  test('the six PAINTED sides differ pairwise, however one is turned or mirrored', () => {
    // The share of texels outside the ring that differ plainly (40 of 765), at the best of the eight ways of laying one side over another.
    const turned = (x: number, y: number, way: number): [number, number] => {
      const [mx, my] = way >= 4 ? [S - 1 - x, y] : [x, y];
      const t = way % 4;
      return t === 0 ? [mx, my] : t === 1 ? [my, S - 1 - mx] : t === 2 ? [S - 1 - mx, S - 1 - my] : [S - 1 - my, mx];
    };
    let least = 1;
    let where = '';
    for (let a = 0; a < 6; a++) for (let b = a + 1; b < 6; b++) {
      let best = 1;
      for (let way = 0; way < 8; way++) {
        let differ = 0;
        let all = 0;
        for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
          if (Math.hypot(x - 31.5, y - 31.5) < RING_OUT + 1) continue;
          all++;
          const p = at(sides[a], x, y);
          const q = at(sides[b], ...turned(x, y, way));
          if (Math.abs(p[0] - q[0]) + Math.abs(p[1] - q[1]) + Math.abs(p[2] - q[2]) > 40) differ++;
        }
        best = Math.min(best, differ / all);
      }
      if (best < least) { least = best; where = `${a} and ${b}`; }
      assert(best > 0.3, `sides ${a} and ${b} differ in only ${(best * 100).toFixed(0)}% of their texels`);
    }
    note(`the two sides most alike (${where}) still differ in ${(least * 100).toFixed(0)}% of their texels, turned and mirrored every way`);
  });

  test('every ladybug and every drop lies WHOLE and flat on its own side, clear of the ring, and no two overlap', () => {
    let smallest = Infinity;
    for (const [f, sd] of LADYBUG_SIDES.entries()) {
      const middles: { u: number; v: number; r: number }[] = [];
      for (const b of sd.bugs) {
        const points = cast(b, (lx, ly) => ladybugCovers(lx, ly, b.scale));
        const shell = cast(b, (lx, ly) => ladybugShell(lx, ly, b.scale));
        assert(shell.length > 0 && points.length > shell.length, `side ${f}: a ladybug with no shell, or nothing but one`);
        const toEdge = Math.min(...points.map(([u, v]) => H - Math.max(Math.abs(u), Math.abs(v))));
        const toRing = Math.min(...points.map(([u, v]) => Math.hypot(u, v) - RING_OUT));
        assert(toEdge >= 0.75, `side ${f}: a ladybug comes within ${toEdge.toFixed(2)} texels of the edge of its side`);
        assert(toRing >= 0.3, `side ${f}: a ladybug is ${toRing.toFixed(2)} texels from the ring round the sticker`);
        // Big enough to read cleanly: a shell twelve texels across or more, a whole ladybug 150 texels or more.
        const across = Math.sqrt((shell.length / 16) * 4 / Math.PI * (7.6 / 8.4));
        assert(across >= 12, `side ${f}: a shell only ${across.toFixed(1)} texels across`);
        assert(points.length / 16 >= 150, `side ${f}: a ladybug of ${(points.length / 16).toFixed(0)} texels`);
        smallest = Math.min(smallest, across);
        middles.push({ u: b.u, v: b.v, r: 9.5 * b.scale });
      }
      for (const d of sd.dew) {
        assert(H - Math.max(Math.abs(d.u), Math.abs(d.v)) - d.r >= 1.5, `side ${f}: a drop at ${d.u}, ${d.v} is on the edge`);
        assert(Math.hypot(d.u, d.v) - d.r - RING_OUT >= 1, `side ${f}: a drop at ${d.u}, ${d.v} is on the ring`);
        assert(d.r >= 1.5 && d.r <= 4.6, `a drop of ${d.r}`);
        middles.push({ u: d.u, v: d.v, r: d.r });
      }
      for (let i = 0; i < middles.length; i++) for (let j = i + 1; j < middles.length; j++) {
        assert(Math.hypot(middles[i].u - middles[j].u, middles[i].v - middles[j].v) > middles[i].r + middles[j].r, `side ${f}: two things on the leaf overlap`);
      }
    }
    note(`the smallest shell is ${smallest.toFixed(1)} texels across; the room beside a sticker is about 21 deep`);
  });

  test('each ladybug is painted glossy: scarlet, black spots, a bright glint, a black head, and a shadow under it', () => {
    for (const [f, sd] of LADYBUG_SIDES.entries()) for (const b of sd.bugs) {
      const texels = new Map<number, number[]>();
      for (const [u, v] of cast(b, (lx, ly) => ladybugShell(lx * 1.12, ly * 1.12, b.scale))) {
        const x = Math.round(u + 31.5);
        const y = Math.round(v + 31.5);
        texels.set(y * S + x, at(sides[f], x, y));
      }
      const all = [...texels.values()];
      const red = all.filter(scarlet).length / all.length;
      const black = all.filter((c) => c[0] + c[1] + c[2] < 150).length / all.length;
      const glint = all.filter((c) => c[0] > 235 && c[1] > 190 && c[2] > 140).length;
      assert(red > 0.4, `side ${f}: a shell only ${(red * 100).toFixed(0)}% scarlet`);
      assert(black > 0.1 && black < 0.45, `side ${f}: a shell ${(black * 100).toFixed(0)}% black`);
      assert(glint >= 1, `side ${f}: a shell with no glint on it`);
      // A dome, not a disc: the scarlet of one shell runs over a wide range of light.
      const lum = all.filter(scarlet).map((c) => c[0] + c[1] + c[2]);
      assert(Math.max(...lum) - Math.min(...lum) > 110, `side ${f}: a flat red shell (${Math.max(...lum) - Math.min(...lum)})`);
      // The head: black, ahead of the shell.
      const hx = Math.round(b.u + Math.cos(b.heading) * 8.7 * b.scale + 31.5);
      const hy = Math.round(b.v + Math.sin(b.heading) * 8.7 * b.scale + 31.5);
      const head = at(sides[f], hx, hy);
      assert(head[0] + head[1] + head[2] < 260, `side ${f}: no black head ahead of a shell (${head.join()})`);
    }
    // The shadow, on a plain green so nothing else is measured: the ground just beyond the shell is much darker
    // down and to the right of it, away from the light, and left alone up and to the left.
    const ground: [number, number, number] = [108, 156, 42];
    for (const scale of [0.83, 0.89]) {
      const near = (dx: number, dy: number) => ladybugOn(ground, dx * 8.1 * scale + dx * 1.9, -1.6 * scale + dy * 8.1 * scale + dy * 1.9, scale);
      const shade = near(Math.SQRT1_2, -Math.SQRT1_2);
      const lit = near(-Math.SQRT1_2, Math.SQRT1_2);
      assert(shade[1] < ground[1] - 38, `a ladybug of ${scale} throws no shadow (${shade.join()} on ${ground.join()})`);
      assert(lit[1] > ground[1] - 12, `a ladybug of ${scale} is dark on its lit side too: an outline, not a shadow (${lit.join()})`);
    }
  });

  test('the leaf is a leaf: lit from the upper left, veined, rolling softly into shade at every edge', () => {
    for (let f = 0; f < 6; f++) {
      const px = sides[f];
      const leaf: number[][] = [];
      let lit = 0;
      let litN = 0;
      let deep = 0;
      let deepN = 0;
      for (let y = 4; y < S - 4; y++) for (let x = 4; x < S - 4; x++) {
        if (Math.hypot(x - 31.5, y - 31.5) < RING_OUT + 3) continue;
        const c = at(px, x, y);
        if (!(c[1] > c[0] && c[1] > c[2] + 40)) continue; // a ladybug, a drop's spark
        leaf.push(c);
        if (y - x > 34) { lit += c[1]; litN++; }
        if (x - y > 34) { deep += c[1]; deepN++; }
      }
      assert(leaf.length > 350, `side ${f}: only ${leaf.length} texels of leaf`);
      if (litN > 20 && deepN > 20) assert(lit / litN > deep / deepN + 20, `side ${f}: the leaf is as bright at its lower right (${(deep / deepN).toFixed(0)}) as its upper left (${(lit / litN).toFixed(0)})`);
      // Veins: pale lines standing well above the leaf's own middle green.
      const greens = leaf.map((c) => c[1]).sort((a, b) => a - b);
      const pale = greens.filter((g) => g > greens[greens.length >> 1] + 22).length;
      assert(pale >= 35, `side ${f}: only ${pale} texels of pale vein`);
      assert(new Set(leaf.map((c) => Math.round(c[1] / 12))).size >= 9, `side ${f}: a flat green`);
      // The edges: the leaf rolls softly into shade, so the outermost ring of texels is a deeper green than the
      // leaf's own middle all the way round. Softly: no frame of near-black, and no saw teeth (the first leaf's
      // were read as a picture frame round every side).
      const middle = greens[greens.length >> 1];
      for (let t = 0; t < S; t++) for (const [x, y] of [[t, 0], [t, S - 1], [0, t], [S - 1, t]]) {
        const c = at(px, x, y);
        assert(c[1] < middle - 8 && c[1] > 85 && c[1] > c[0] && c[1] > c[2], `side ${f}: the edge is ${c.join()} at ${x}, ${y}, the leaf's middle green ${middle}`);
      }
      const along = (t: number) => at(px, t, 0)[1];
      let teeth = 0;
      for (let t = 2; t < S - 2; t++) teeth = Math.max(teeth, Math.abs(along(t) - along(t - 1)));
      assert(teeth < 16, `side ${f}: the edge steps by ${teeth} from one texel to the next along it`);
    }
  });

  test('the Green sticker reads on the green leaf: every texel of leaf is far from Green, darker or yellower, and the ring is pale in a dark shadow', () => {
    let nearest = Infinity;
    let cooler = 0;
    let greens = 0;
    for (let f = 0; f < 6; f++) {
      const px = sides[f];
      let ring = 0;
      let ringN = 0;
      let shadow = 0;
      let shadowN = 0;
      for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
        const d = Math.hypot(x - 31.5, y - 31.5);
        if (d < RADIUS) continue;
        const c = at(px, x, y);
        const lab = labOf(c);
        if (d > RADIUS * 1.03 && d < RING_OUT - 0.6) { ring += c[0] + c[1] + c[2]; ringN++; }
        if (d > RING_OUT + 0.6 && d < RING_OUT + 1.6) { shadow += c[0] + c[1] + c[2]; shadowN++; }
        nearest = Math.min(nearest, gap(lab, GREEN));
        if (c[1] > c[0] && c[1] > c[2] + 40) {
          greens++;
          // Yellower than the Green face (Lab b over a: the Green face is at -0.61), or much darker.
          if (!(lab[2] > -lab[1] * 0.9 || lab[0] < GREEN[0] - 25)) cooler++;
        }
      }
      // The band round the sticker is pale (well above the leaf's brightest green) and the leaf just outside it is in shadow.
      assert(ring / ringN > 520, `side ${f}: the ring round the sticker averages ${(ring / ringN).toFixed(0)} of 765`);
      assert(shadow / shadowN < ring / ringN - 230, `side ${f}: no dark shadow outside the pale ring (${(shadow / shadowN).toFixed(0)} against ${(ring / ringN).toFixed(0)})`);
    }
    assert(nearest > 28, `a texel of the dice is only ΔLab ${nearest.toFixed(1)} from the Green face: a SHELL's distance is asked of every texel here`);
    assertEqual(cooler, 0, `texels of leaf as cool and as bright as the Green face (of ${greens})`);
    assert(gap(toLab(skinById('ladybug').body), GREEN) > 30, 'the body color is too near the Green face');
    note(`the nearest texel of the whole dice to the Green face is ΔLab ${nearest.toFixed(1)}; the body ${skinById('ladybug').body} is ${gap(toLab(skinById('ladybug').body), GREEN).toFixed(1)}`);
  });

  test('the Red sticker reads beside the red shells: scarlet not crimson, small, and never touching a sticker', () => {
    let nearest = Infinity;
    let most = 0;
    for (let f = 0; f < 6; f++) {
      let reds = 0;
      for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
        const d = Math.hypot(x - 31.5, y - 31.5);
        if (d < RADIUS) continue;
        const c = at(sides[f], x, y);
        if (!(c[0] > 120 && c[0] > c[1] * 2 && c[2] < 110)) continue;
        reds++;
        nearest = Math.min(nearest, gap(labOf(c), RED));
        assert(d > RADIUS + 2.5, `side ${f}: red paint ${(d - RADIUS).toFixed(1)} texels from the sticker`);
      }
      // A few small shells on a green dice: red is never the color of a side.
      assert(reds / (S * S) < 0.14, `side ${f} is ${((reds / (S * S)) * 100).toFixed(0)}% red`);
      most = Math.max(most, reds / (S * S));
    }
    assert(nearest > 15.5, `a red texel is only ΔLab ${nearest.toFixed(1)} from the Red face`);
    note(`the nearest red texel to the Red face is ΔLab ${nearest.toFixed(1)}; the reddest side is ${(most * 100).toFixed(0)}% red`);
  });

  test('the shelf card shows one big ladybug on the leaf', () => {
    const skin = skinById('ladybug');
    const shell = shellSampler('ladybug', skin.body, skin.body);
    const card = cardSquare('ladybug', shell, false);
    let red = 0;
    let onDice = 0;
    let glint = 0;
    for (let y = 12; y < 52; y++) for (let x = 12; x < 52; x++) {
      if (Math.hypot(x - 31.5, y - 31.5) > 19) continue;
      const c = card.texel(x, y);
      if (scarlet(c)) red++;
      if (c[0] > 235 && c[1] > 190 && c[2] > 140) glint++;
      if (scarlet(shell(x, y))) onDice++;
    }
    assert(red > 220, `the card's ladybug is only ${red} texels of scarlet`);
    assert(glint >= 3, 'the card\'s ladybug has no glint');
    assertEqual(onDice, 0, 'the dice paints red under its sticker');
  });

  test('it paints in the time its neighbors do', () => {
    const time = (id: string) => {
      let best = Infinity;
      for (let run = 0; run < 3; run++) {
        const t0 = performance.now();
        for (let f = 0; f < 6; f++) side(id, f);
        best = Math.min(best, performance.now() - t0);
      }
      return best;
    };
    const mine = time('ladybug');
    const panda = time('panda');
    const sushi = time('sushi');
    note(`six sides: Ladybug ${mine.toFixed(0)} ms, Panda ${panda.toFixed(0)} ms, Sushi ${sushi.toFixed(0)} ms`);
    assert(mine < panda * 1.6, `the Ladybug takes ${mine.toFixed(0)} ms against the Panda's ${panda.toFixed(0)}`);
    assert(mine < sushi * 1.1, `the Ladybug takes ${mine.toFixed(0)} ms against the Sushi's ${sushi.toFixed(0)}`);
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
