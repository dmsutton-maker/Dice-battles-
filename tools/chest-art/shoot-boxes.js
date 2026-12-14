// node tools/chest-art/shoot-boxes.js <outdir>
// Draws the three Mystery Boxes, each on a clear background. See README.md.
const { chromium } = require('playwright');
const path = require('path');
(async () => {
  const out = process.argv[2] || '/tmp';
  const size = Number(process.env.SIZE || 720);
  const browser = await chromium.launch({
    ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}),
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'],
  });
  const page = await browser.newPage({ viewport: { width: size, height: size } });
  page.on('pageerror', (e) => console.log('PAGE THROW:', e.message));
  for (const name of ['wooden', 'silver', 'golden']) {
    await page.goto('file://' + path.resolve(__dirname, 'boxes.html') + `?box=${name}&size=${size}`);
    await page.waitForFunction('window.__ready === true', { timeout: 20000 });
    await page.screenshot({ path: path.join(out, `box-${name}.png`), omitBackground: true });
    console.log('box', name);
  }
  await browser.close();
})();
