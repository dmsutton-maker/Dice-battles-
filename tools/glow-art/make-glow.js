// node tools/glow-art/make-glow.js
//
// Draws the two pictures every glow in the Shop is made of, into
// assets/ui/:
//
//   glow-soft.png   a soft round light, brightest in the middle and gone
//                   by the edge (behind the free chest and the boxes)
//   glow-rays.png   the same light with twelve soft rays in it (the burst
//                   when a chest or a box opens)
//
// Both are WHITE with only their alpha changing, so the game colors them
// with `tintColor` and one file serves the wood, silver and gold glows.
// A glow is this picture scaled and faded by the native driver: no
// shadow, no blur, nothing drawn per frame (src/ui/Glow.tsx).
//
// Nothing to install: the PNG is written by hand with node's own zlib.
// The dither is seeded, so a run writes the same bytes every time.
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const crcTable = Array.from({ length: 256 }, (_v, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc(buf) {
  let c = 0xffffffff;
  for (const b of buf) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const head = Buffer.alloc(8);
  head.writeUInt32BE(data.length, 0);
  head.write(type, 4, 'ascii');
  const tail = Buffer.alloc(4);
  tail.writeUInt32BE(crc(Buffer.concat([head.subarray(4), data])), 0);
  return Buffer.concat([head, data, tail]);
}
/** A white picture whose alpha is `alphaAt(x, y)`, 0 to 1 (gray + alpha, 8 bit). */
function png(size, alphaAt) {
  const rows = Buffer.alloc(size * (1 + size * 2));
  let seed = 12345;
  const noise = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296 - 0.5;
  };
  for (let y = 0; y < size; y++) {
    const at = y * (1 + size * 2);
    rows[at] = 0; // no filter
    for (let x = 0; x < size; x++) {
      const a = alphaAt(x + 0.5, y + 0.5);
      // Under one step of dither, so a glow stretched to three times
      // its size shows no rings on the dark sky.
      const v = a <= 0 ? 0 : Math.max(0, Math.min(255, Math.round(a * 255 + noise() * 0.9)));
      rows[at + 1 + x * 2] = 255;
      rows[at + 2 + x * 2] = v;
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bits
  ihdr[9] = 4; // gray with alpha
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(rows, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

const SIZE = 192;
const smooth = (t) => t * t * (3 - 2 * t);
/** 1 in the middle, 0 from the edge outward, with no corner showing. */
const falloff = (r) => (r >= 1 ? 0 : smooth(1 - r) ** 1.6);

const soft = png(SIZE, (x, y) => falloff(Math.hypot(x - SIZE / 2, y - SIZE / 2) / (SIZE / 2)));

const RAYS = 12;
const rays = png(SIZE, (x, y) => {
  const dx = x - SIZE / 2;
  const dy = y - SIZE / 2;
  const r = Math.hypot(dx, dy) / (SIZE / 2);
  if (r >= 1) return 0;
  const a = Math.atan2(dy, dx);
  // Twelve rays, every other one shorter, soft at their sides.
  const beam = Math.pow(0.5 + 0.5 * Math.cos(a * RAYS), 1.5);
  const long = 0.5 + 0.5 * Math.cos(a * (RAYS / 2));
  const reach = 0.72 + 0.28 * long;
  const ray = beam * smooth(Math.max(0, 1 - r / reach));
  // A soft light in the middle, so the rays come out of a glow and not
  // out of a point.
  const core = Math.sqrt(falloff(Math.min(1, r / 0.8)));
  return Math.min(1, core * 0.75 + ray * 0.6 * (1 - core * 0.4));
});

const out = path.resolve(__dirname, '../../assets/ui');
fs.writeFileSync(path.join(out, 'glow-soft.png'), soft);
fs.writeFileSync(path.join(out, 'glow-rays.png'), rays);
console.log(`glow-soft.png ${soft.length} bytes, glow-rays.png ${rays.length} bytes, ${SIZE}px`);
