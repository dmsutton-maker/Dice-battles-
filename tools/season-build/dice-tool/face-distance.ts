/**
 * How far a colour is from each of the six face colours, measured the
 * way tests/screen.test.ts measures it (CIE Lab, plain Euclidean).
 *
 *   npx tsx <this file> '#2e3448' '#d8e8ff'
 *
 * A SHELL (a skin's `body`, or a mask painter's `ink`) must be MORE THAN
 * 28 from every face. Any other colour a painter mixes must be MORE THAN
 * 12 from every face.
 */
const FACES: [string, string][] = [
  ['Red', '#cc2533'], ['Blue', '#043fe0'], ['Green', '#33cc6b'],
  ['Yellow', '#ffe521'], ['Purple', '#cc79fc'], ['Orange', '#fc8403'],
];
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
for (const arg of process.argv.slice(2)) {
  const hex = arg.toLowerCase();
  if (!/^#[0-9a-f]{6}$/.test(hex)) throw new Error(`"${arg}" is not a #rrggbb colour`);
  const a = toLab(hex);
  const all = FACES.map(([label, face]) => {
    const b = toLab(face);
    return { label, d: Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) };
  }).sort((p, q) => p.d - q.d);
  const near = all[0];
  const verdict = near.d > 28 ? 'fine as a shell' : near.d > 12 ? 'TOO CLOSE for a shell; fine as painted detail' : 'TOO CLOSE for anything';
  console.log(`${hex}  nearest ${near.label.padEnd(6)} ΔLab ${near.d.toFixed(1).padStart(5)}   ${verdict}`);
}
