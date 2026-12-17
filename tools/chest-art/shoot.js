// node tools/chest-art/shoot.js <outdir>
// Draws the chest shut, at each step of opening, and open and empty,
// each on a clear background. See README.md.
const { chromium } = require('playwright');
const path = require('path');
const FRAMES = [
  ['chest-0', 'open=0'],
  ['chest-1', 'open=0.16'],
  ['chest-2', 'open=0.45'],
  ['chest-3', 'open=0.8'],
  ['chest-4', 'open=1'],
  ['chest-empty', 'open=1&empty=1'],
];
(async () => {
  const out = process.argv[2] || '/tmp';
  const size = Number(process.env.SIZE || 720);
  const browser = await chromium.launch({
    ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}),
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'],
  });
  const page = await browser.newPage({ viewport: { width: size, height: size } });
  page.on('pageerror', (e) => console.log('PAGE THROW:', e.message));
  for (const [name, query] of FRAMES) {
    await page.goto('file://' + path.resolve(__dirname, 'index.html') + `?${query}&size=${size}`);
    await page.waitForFunction('window.__ready === true', { timeout: 20000 });
    await page.screenshot({ path: path.join(out, `${name}.png`), omitBackground: true });
    console.log(name, 'mouth at', JSON.stringify(await page.evaluate('window.__mouth')));
  }
  await browser.close();
})();
