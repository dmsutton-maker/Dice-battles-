// node tools/chest-art/shoot-boxes.js <outdir>
// Draws the three Mystery Boxes, shut and with the lid popped, each on a
// clear background. See README.md.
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
  // Each box shut, and with its lid popped (box-<name>-open.png).
  for (const name of ['wooden', 'silver', 'golden']) {
    for (const lid of ['', 'open']) {
      await page.goto('file://' + path.resolve(__dirname, 'boxes.html') + `?box=${name}&size=${size}` + (lid ? `&lid=${lid}` : ''));
      await page.waitForFunction('window.__ready === true', { timeout: 20000 });
      await page.screenshot({ path: path.join(out, `box-${name}${lid ? '-' + lid : ''}.png`), omitBackground: true });
      console.log('box', name, lid);
    }
  }
  await browser.close();
})();
