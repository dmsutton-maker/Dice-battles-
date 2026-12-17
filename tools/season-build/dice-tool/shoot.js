/*
 * Photographs dice through one of two bundles (see dice-shot.sh, which
 * builds them and calls this).
 *
 *   node shoot.js <view> <id> [<id> ...]
 *
 *   close | table        the game's own tools/die-preview page: the real
 *                        DieMesh at rest, all the ids in one picture
 *   roll | land | rest | sink
 *                        effect-entry.tsx: the skin's DieEffect run to
 *                        that moment, one picture per id
 *
 * Environment: WORK (where the bundles are), OUT_DIR, ARENA, CAM
 * (close | game), T (board clock seconds, for a shell that moves),
 * SYMBOLS=1, SCALE (device pixels per CSS pixel), SEED.
 */
const { chromium } = require('playwright');
const path = require('path');

const [view = 'close', ...ids] = process.argv.slice(2);
const WORK = process.env.WORK;
const OUT_DIR = process.env.OUT_DIR;
const ARENA = process.env.ARENA || 'castle';
const still = view === 'close' || view === 'table';

(async () => {
  const browser = await chromium.launch({
    ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}),
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'],
  });
  const shots = still ? [ids] : ids.map((id) => [id]);
  let failed = false;
  for (const group of shots) {
    const cam = process.env.CAM || 'close';
    const phone = view === 'table' || (!still && cam === 'game');
    const w = phone ? 393 : 900;
    const h = phone ? 852 : still ? 520 : 640;
    const scale = Number(process.env.SCALE || (phone ? 3 : 2));
    const page = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: scale });
    page.on('pageerror', (e) => {
      failed = true;
      console.log('PAGE THROW:', e.message);
    });
    page.on('console', (m) => {
      if (m.type() === 'error') console.log('PAGE ERROR:', m.text());
    });
    const q = still
      ? new URLSearchParams({
          view, skins: group.join(','), w: String(w), h: String(h),
          symbols: process.env.SYMBOLS === '1' ? '1' : '0', arena: ARENA, fishT: process.env.T || '0',
        })
      : new URLSearchParams({
          skin: group[0], moment: view, cam, arena: ARENA, w: String(w), h: String(h),
          t: process.env.T || '2.5', seed: process.env.SEED || '7',
        });
    const index = path.join(WORK, still ? 'die' : 'fx', 'index.html');
    await page.goto('file://' + index + '?' + q);
    await page.waitForFunction('window.__ready === true', { timeout: 60000 }).catch(() => {
      failed = true;
      console.log('  (timed out waiting for the page to say it is ready)');
    });
    const tag = [view, !still && cam === 'game' ? 'game' : '', ARENA !== 'castle' ? ARENA : '', process.env.SYMBOLS === '1' ? 'symbols' : '']
      .filter(Boolean).join('-');
    const out = path.join(OUT_DIR, `die-${group.join('+')}-${tag}.png`);
    await page.screenshot({ path: out });
    await page.close();
    console.log(out);
  }
  await browser.close();
  process.exit(failed ? 1 : 0);
})();
