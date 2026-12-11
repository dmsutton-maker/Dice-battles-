/*
  A copy of tools/arena-preview/shoot.js that loads the page from a
  folder OUTSIDE the repo (INDEX), so two builders can each bundle their
  own copy of the game and never overwrite tools/arena-preview/bundle.js.

  env: INDEX   path of the index.html beside the bundle (required)
       OUT_DIR where the PNGs go (required)
       QUERY   passed straight to entry.tsx: hazards=1&prisoners=1&mode=classic&t=6&top=1&cam=...&menu=pair&skin=classic
       TAG     added to the file name: arena-<id>-<TAG>.png
       SCALE   device pixel ratio, default 1 (393x852). 2 gives 786x1704.
       SETTLE  extra milliseconds to wait before the shot, default 3000.
               A board opens on a quick low-detail floor and swaps the real
               one in when it has been painted between frames
               (textureCache.ts progressiveTexture); the repo's own shoot.js
               does not wait for that, and a heavy floor comes out as blurry
               blocks.
  args: arena ids
*/
const { chromium } = require('playwright');
const path = require('path');
const IDS = process.argv.slice(2);
(async () => {
  const browser = await chromium.launch({
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'],
  });
  const page = await browser.newPage({
    viewport: { width: 393, height: 852 },
    deviceScaleFactor: Number(process.env.SCALE || 1),
  });
  let errors = 0;
  page.on('console', (m) => { if (m.type() === 'error') { errors++; console.log('PAGE ERROR:', m.text()); } });
  page.on('pageerror', (e) => { errors++; console.log('PAGE THROW:', e.message); });
  for (const id of IDS) {
    const extra = process.env.QUERY ? '&' + process.env.QUERY : '';
    await page.goto('file://' + path.resolve(process.env.INDEX) + '?id=' + id + extra);
    const ready = await page.waitForFunction('window.__ready === true', { timeout: 30000 }).then(() => true).catch(() => false);
    if (!ready) { errors++; console.log('NOT READY:', id, '(the page never drew; read the PAGE lines above)'); }
    await page.waitForTimeout(Number(process.env.SETTLE || 3000));
    const tag = process.env.TAG ? '-' + process.env.TAG : '';
    const file = path.join(process.env.OUT_DIR, `arena-${id}${tag}.png`);
    await page.screenshot({ path: file });
    console.log('shot', file);
  }
  await browser.close();
  process.exit(errors ? 1 : 0);
})();
