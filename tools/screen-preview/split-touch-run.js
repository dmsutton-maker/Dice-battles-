const { chromium } = require('playwright');
const path = require('path');
(async () => {
  const browser = await chromium.launch({ args: ['--no-sandbox'] });
  for (const mode of ['old', 'v189', 'new']) {
    const ctx = await browser.newContext({ viewport: { width: 400, height: 800 }, hasTouch: true });
    const page = await ctx.newPage();
    await page.goto('file://' + path.resolve(__dirname, 'split-touch.html') + '?mode=' + mode);
    await page.waitForFunction('window.__ready === true');
    const cdp = await ctx.newCDPSession(page);
    const send = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts });
    const A = { x: 200, y: 600, id: 1 }; // bottom player
    const B = { x: 200, y: 200, id: 2 }; // top player
    const results = {};
    // 1. A thumb rests on the bottom half; the top player taps three times.
    await page.evaluate(() => (window.__throws.length = 0));
    // (A touchEnd that names a point lifts THAT point; `raw` below is the
    // browser's own record of which finger went down and up, to prove it.)
    await page.evaluate(() => {
      window.__raw = [];
      for (const type of ['touchstart', 'touchend']) {
        document.addEventListener(type, (e) => {
          for (const t of e.changedTouches) window.__raw.push(`${type === 'touchstart' ? 'down' : 'up'}@${t.pageY}`);
        }, true);
      }
    });
    await send('touchStart', [A]);
    for (let i = 0; i < 3; i++) {
      await send('touchStart', [A, B]); await page.waitForTimeout(60);
      await send('touchEnd', [B]); await page.waitForTimeout(60);
    }
    results.restingThumb = await page.evaluate(() => window.__throws.slice());
    results.raw = await page.evaluate(() => window.__raw.join(' '));
    await send('touchEnd', []); await page.waitForTimeout(60);
    // 2. Both tap at once, overlapping.
    await page.evaluate(() => (window.__throws.length = 0));
    for (let i = 0; i < 3; i++) {
      await send('touchStart', [A]); await page.waitForTimeout(20);
      await send('touchStart', [A, B]); await page.waitForTimeout(40);
      await send('touchEnd', [B]); await page.waitForTimeout(20);
      await send('touchEnd', []); await page.waitForTimeout(60);
    }
    results.overlappingTaps = await page.evaluate(() => window.__throws.slice());
    // 2b. Clean taps, one player at a time, the finger not moving at all.
    await page.evaluate(() => (window.__throws.length = 0));
    for (const P of [A, B, A, B]) {
      await send('touchStart', [P]); await page.waitForTimeout(40);
      await send('touchEnd', []); await page.waitForTimeout(40);
    }
    results.cleanTaps = await page.evaluate(() => window.__throws.slice());
    // 2c. Both fingers land in the same instant and lift in the same instant.
    await page.evaluate(() => (window.__throws.length = 0));
    for (let i = 0; i < 3; i++) {
      await send('touchStart', [A, B]); await page.waitForTimeout(50);
      await send('touchEnd', []); await page.waitForTimeout(60);
    }
    results.sameInstant = (await page.evaluate(() => window.__throws.slice())).sort();
    // 3. One at a time, for comparison.
    await page.evaluate(() => (window.__throws.length = 0));
    for (const P of [A, B, A, B]) {
      await send('touchStart', [P]); await page.waitForTimeout(40);
      await send('touchEnd', []); await page.waitForTimeout(40);
    }
    results.takingTurns = await page.evaluate(() => window.__throws.slice());
    console.log(mode, JSON.stringify(results));
    await ctx.close();
  }
  await browser.close();
})();
