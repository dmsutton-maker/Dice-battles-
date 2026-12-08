// node tools/screen-preview/look-shoot.js <outdir> [frame ...]
// One PNG per frame, each drawn in a phone-sized window so anything
// that reads the window's width (the card grids) lays out as on a phone.
const { chromium } = require('playwright');
const path = require('path');
const ALL = ['home', 'store', 'inventory', 'cups', 'records', 'news', 'reward', 'battlemenu', 'tutorial', 'boot', 'confirm', 'previewbar', 'banner', 'crash'];
(async () => {
  const out = process.argv[2] || '/tmp';
  const names = process.argv.slice(3).length ? process.argv.slice(3) : ALL;
  const W = Number(process.env.W || 393);
  const H = Number(process.env.H || 852);
  const browser = await chromium.launch({
    ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}),
    args: ['--no-sandbox'],
  });
  for (const n of names) {
    const page = await browser.newPage({ viewport: { width: W, height: H } });
    page.on('pageerror', (e) => console.log(n, 'PAGE THROW:', e.message));
    await page.goto('file://' + path.resolve(__dirname, 'look.html') + `?only=${n}&w=${W}&h=${H}` + (process.env.Q ? '&' + process.env.Q : ''));
    await page.waitForFunction('window.__ready === true', { timeout: 20000 }).catch(() => {});
    if (process.env.SCROLL) {
      await page.mouse.move(W / 2, H / 2);
      await page.mouse.wheel(0, Number(process.env.SCROLL));
      await page.waitForTimeout(400);
    }
    await page.screenshot({ path: path.join(out, `look-${n}.png`) });
    await page.close();
  }
  console.log('shot', names.join(' '));
  await browser.close();
})();
