/**
 * One die laid out flat, big enough to judge: the shelf card, then the
 * six sides unfolded as a cross, once bare and once with the six colour
 * stickers drawn on, which is how a player sees them.
 *
 *   cd /home/user/Dice-battles- && npx tsx <this file> <out.png> <skin id>
 *
 * The cross is the die's own unfolding (patterns.ts, DIE_FACE_SLOTS and
 * dieFaceSampler): the middle row is the strip that runs round the four
 * sides (+Z, +X, -Z, -X, left to right, touching), with the top above
 * +Z and the bottom below it. Everything is drawn with "up the die" up
 * the picture, so a design that flows over an edge can be seen to flow:
 * between neighbouring squares of the strip, and from +Z up onto the top
 * and down onto the bottom. (The strip's right-hand end joins its
 * left-hand end; the top's and bottom's other three edges join the other
 * three sides, which a flat picture cannot show: the 3D close view does.)
 *
 * Nothing here is a second painter: the card is the game's own
 * shellPreviewUri and every side is dieFacePixels, the pixels DieMesh
 * puts on the die.
 */
import { writeFileSync } from 'node:fs';
import { deflateSync, inflateSync } from 'node:zlib';

const REPO = process.env.REPO ?? '/home/user/Dice-battles-';
const K = Number(process.env.K ?? 4); // picture pixels per texel
const S = 64;

async function main(): Promise<void> {
  const [out, id] = process.argv.slice(2);
  if (!out || !id) throw new Error('usage: sheet.ts <out.png> <skin id>');
  const { DICE_SKINS } = await import(`${REPO}/src/game/diceSkins.ts`);
  const { DIE_FACE_COLORS } = await import(`${REPO}/src/game/colors.ts`);
  const { dieFacePixels, STICKER_FRACTION } = await import(`${REPO}/src/dice/patterns.ts`);
  const { shellPreviewUri } = await import(`${REPO}/src/dice/preview.ts`);
  const skin = DICE_SKINS.find((s: { id: string }) => s.id === id);
  if (!skin) throw new Error(`no skin "${id}" in src/game/diceSkins.ts`);
  if (skin.pattern === 'plain') throw new Error(`${id} is a plain skin: nothing is painted on it`);

  const cell = S * K;
  const gap = Math.round(cell / 4);
  const crossW = cell * 4;
  const W = gap + cell + gap + crossW + gap + crossW + gap;
  const H = gap + cell * 3 + gap;
  const img = new Uint8Array(W * H * 3).fill(38);

  const put = (x: number, y: number, r: number, g: number, b: number) => {
    if (x < 0 || y < 0 || x >= W || y >= H) return;
    const i = (y * W + x) * 3;
    img[i] = r; img[i + 1] = g; img[i + 2] = b;
  };
  /** A square of `size` texels at (ox, oy); `flip` draws row 0 at the bottom. */
  const blit = (px: ArrayLike<number>, size: number, ox: number, oy: number, scale: number, flip: boolean) => {
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const s = (y * size + x) * 3;
        const dy = flip ? size - 1 - y : y;
        for (let j = 0; j < scale; j++) for (let i = 0; i < scale; i++) put(ox + x * scale + i, oy + dy * scale + j, px[s], px[s + 1], px[s + 2]);
      }
    }
  };
  const hex = (h: string) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
  const sticker = (ox: number, oy: number, colour: string) => {
    const [r, g, b] = hex(colour);
    const R = STICKER_FRACTION * cell;
    for (let y = 0; y < cell; y++) {
      for (let x = 0; x < cell; x++) {
        if (Math.hypot(x + 0.5 - cell / 2, y + 0.5 - cell / 2) < R) put(ox + x, oy + y, r, g, b);
      }
    }
  };

  // The shelf card: the game's own PNG, decoded (stored deflate, filter 0).
  const uri: string = shellPreviewUri(skin);
  const png = Buffer.from(uri.slice(uri.indexOf(',') + 1), 'base64');
  const cardSize = png.readUInt32BE(16);
  const idat: Buffer[] = [];
  for (let p = 8; p < png.length; ) {
    const len = png.readUInt32BE(p);
    if (png.toString('latin1', p + 4, p + 8) === 'IDAT') idat.push(png.subarray(p + 8, p + 8 + len));
    p += 12 + len;
  }
  const raw = inflateSync(Buffer.concat(idat));
  const card = new Uint8Array(cardSize * cardSize * 3);
  for (let y = 0; y < cardSize; y++) raw.copy(card, y * cardSize * 3, y * (cardSize * 3 + 1) + 1, (y + 1) * (cardSize * 3 + 1));
  // The card is shown the way the shelf shows it: row 0 at the top.
  blit(card, cardSize, gap, gap, Math.max(1, Math.round(cell / cardSize)), false);

  // The six sides, in three.js face order: +X, -X, top, bottom, +Z, -Z.
  const faces = [0, 1, 2, 3, 4, 5].map((f) => dieFacePixels(skin.pattern, skin.body, skin.ink ?? skin.body, f));
  // Where each sits in the cross: [column, row] in cells.
  const place: Record<number, [number, number]> = { 4: [0, 1], 0: [1, 1], 5: [2, 1], 1: [3, 1], 2: [0, 0], 3: [0, 2] };
  for (const withStickers of [false, true]) {
    const cx = gap + cell + gap + (withStickers ? crossW + gap : 0);
    for (let f = 0; f < 6; f++) {
      const [c, r] = place[f];
      blit(faces[f], S, cx + c * cell, gap + r * cell, K, true);
      if (withStickers) sticker(cx + c * cell, gap + r * cell, DIE_FACE_COLORS[f].hex);
    }
  }

  // PNG out.
  const rows = Buffer.alloc((W * 3 + 1) * H);
  for (let y = 0; y < H; y++) Buffer.from(img.buffer, y * W * 3, W * 3).copy(rows, y * (W * 3 + 1) + 1);
  const table = [...Array(256)].map((_, n) => {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    return c >>> 0;
  });
  const crc = (b: Buffer) => {
    let c = 0xffffffff;
    for (const v of b) c = table[(c ^ v) & 255] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  };
  const chunk = (tag: string, d: Buffer) => {
    const l = Buffer.alloc(4);
    l.writeUInt32BE(d.length);
    const body = Buffer.concat([Buffer.from(tag), d]);
    const c = Buffer.alloc(4);
    c.writeUInt32BE(crc(body));
    return Buffer.concat([l, body, c]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(W, 0);
  ihdr.writeUInt32BE(H, 4);
  ihdr[8] = 8;
  ihdr[9] = 2;
  writeFileSync(out, Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr), chunk('IDAT', deflateSync(rows)), chunk('IEND', Buffer.alloc(0)),
  ]));
  console.log(out);
}

main().catch((error) => {
  console.error(String(error instanceof Error ? error.message : error));
  process.exit(1);
});
