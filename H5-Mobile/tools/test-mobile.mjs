// Run after build:h5. Uses the locally installed Chrome and the actual H5
// files. This is a mobile viewport smoke test, not a physical device score.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'playwright');
const browser = await chromium.launch({ channel: 'chrome', headless: true });
const dir = resolve(process.argv[2] || 'web');
const server=createServer((req,res)=>{
  const js=req.url.split('?')[0]==='/game.js';
  res.setHeader('Content-Type',js?'application/javascript; charset=utf-8':'text/html; charset=utf-8');
  res.end(readFileSync(resolve(dir,js?'game.js':'index.html')));
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const url='http://127.0.0.1:'+server.address().port+'/';
const viewport = { width: 844, height: 390 };
const errors = [];

async function phone(apple) {
  const page = await browser.newPage({
    viewport, isMobile: true, hasTouch: true, deviceScaleFactor: 3,
    userAgent: apple ? 'Mozilla/5.0 (iPhone; CPU iPhone OS 15_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148'
      : 'Mozilla/5.0 (Linux; Android 13; wv) AppleWebKit/537.36 Chrome/113.0 Mobile Safari/537.36'
  });
  page.on('pageerror', err => errors.push(err.message));
  await page.addInitScript(apple => {
    Object.defineProperty(navigator, 'deviceMemory', { value: apple ? undefined : 4 });
    if (apple) delete window.DecompressionStream;
  }, apple);
  return page;
}

async function ready(page) {
  await page.waitForFunction(() => window.parkStartIssue || document.querySelector('#splash')?.hidden,
    null, { timeout: 150000 });
  assert.equal(await page.evaluate(() => window.parkStartIssue?.code), undefined);
  assert.equal(await page.evaluate(() => JSON.parse(history.state.parkBoot).r), 2);
  await page.locator('#fireTouch').waitFor({ state: 'visible' });
}

async function fullscreen(page, combat) {
  for (const size of [{ width: 667, height: 375 }, { width: 932, height: 430 }, viewport]) {
    await page.setViewportSize(size);
    await page.waitForFunction(() => {
      const b = document.querySelector('#world').getBoundingClientRect();
      return !b.x && !b.y && b.width === innerWidth && b.height === innerHeight;
    });
    await page.waitForTimeout(260);
    const hits = await page.evaluate(combat => {
      const ids = ['stick','fireTouch'];
      if (combat) ids.push('zReloadBtn','zPulseBtn');
      return ids.map(id => {
        const el = document.getElementById(id), b = el.getBoundingClientRect();
        const target = document.elementFromPoint(b.x+b.width/2,b.y+b.height/2);
        return [id, Math.round(b.width), Math.round(b.height), el.contains(target), target?.id];
      });
    }, combat);
    console.log('Full viewport', size, combat, JSON.stringify(hits));
    assert.ok(hits.every(([,w,h,hit]) => w && h && hit));
  }
}

try {
  const page = await phone(false);
  await page.goto(url);
  await ready(page);
  const report = await page.evaluate(async () => {
    const canvas = document.querySelector('#world');
    const stamps = [];
    for (let i = 0; i < 90; i++) {
      await new Promise(resolve => requestAnimationFrame(resolve));
      stamps.push(performance.now());
    }
    return { width: canvas.width, height: canvas.height, fps: 86000 / (stamps[89] - stamps[3]) };
  });
  console.log('Mobile viewport', report);
  assert.ok(report.width * report.height > 0 && report.width * report.height <= 560000);
  await page.tap('#fireTouch');
  await fullscreen(page, false);
  await page.tap('[data-fast=menu]');
  await page.tap('[data-go="zombie"]');
  await page.tap('#zPauseBtn');
  await page.tap('#zResume');
  await fullscreen(page, true);
  await page.tap('#zReloadBtn');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.locator('#landscapeGate').waitFor({ state: 'visible' });
  await page.setViewportSize(viewport);
  await page.locator('#landscapeGate').waitFor({ state: 'hidden' });
  await page.tap('#fireTouch');
  await page.close();

  // Fail the main download twice. A third launch should not request
  // another copy until the player explicitly continues in this document.
  const recovery = await phone(true);
  let requests = 0;
  await recovery.route('**/game.js*', route => ++requests < 3 ? route.abort() : route.continue());
  await recovery.goto(url);
  await recovery.waitForFunction(() => !!window.parkStartIssue);
  await recovery.reload();
  await recovery.waitForFunction(() => !!window.parkStartIssue);
  await recovery.reload();
  await recovery.locator('#loadRetry[data-resume]').waitFor({ state: 'visible' });
  assert.equal(requests, 2);
  assert.equal(await recovery.evaluate(() => !!window.parkPhoneSafe && !window.siegeStartup), true);
  const initialTime = await recovery.evaluate(() => performance.timeOrigin);
  await recovery.tap('#loadRetry');
  await ready(recovery);
  assert.equal(await recovery.evaluate(() => performance.timeOrigin), initialTime);
  assert.equal(requests, 3);
  assert.deepEqual(errors, []);
  console.log('Touch controls, combat, rotation and interrupted startup passed.');
} finally {
  server.close();await browser.close();
}
