// crop.js <in.png> <out.png> <x> <y> <w> <h> [scale]  (nearest-neighbour enlarge)
const { PNG } = require('pngjs');
const fs = require('fs');
const [inp, out, x, y, w, h, k = 1] = process.argv.slice(2).map((v, i) => (i < 2 ? v : Number(v)));
const src = PNG.sync.read(fs.readFileSync(inp));
const dst = new PNG({ width: w * k, height: h * k });
for (let j = 0; j < h * k; j++) for (let i = 0; i < w * k; i++) {
  const s = ((y + Math.floor(j / k)) * src.width + x + Math.floor(i / k)) * 4;
  const d = (j * dst.width + i) * 4;
  for (let c = 0; c < 4; c++) dst.data[d + c] = src.data[s + c];
}
fs.writeFileSync(out, PNG.sync.write(dst));
console.log(out);
