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

try{
 const page=await phone(false);
 page.on('pageerror',e=>console.error(e.stack));
 const code=readFileSync(resolve(dir,'game.js'),'utf8'),hook='StreetStart.builtCity()';
 assert.ok(code.includes(hook));
 await page.route('**/game.js*',r=>r.fulfill({contentType:'application/javascript; charset=utf-8',
   body:code.replace(hook,()=>'(window.economy=()=>({guard,tool,gate,Online,Pack,FieldNet,streetShot,canBreakScene,takeGear,soloGuns,hasNova,claimCrown})), '+hook)}));
 await page.goto(url);await ready(page);

 const snap=name=>page.screenshot({path:'dist/'+name+'.png',scale:'css'});
 await page.waitForTimeout(450);await snap('street');
 await page.tap('[data-fast=fold]');await page.tap('[data-fast=fold]');{
 await page.tap('[data-fast=store]');await snap('market');
 await page.tap('[data-kind=car]');assert.ok(await page.locator('[data-sku]').count()>1);
 await page.tap('[data-buy]');await page.locator('[data-mn=order]').waitFor();
 await page.tap('#onHang');await page.tap('[data-fast=store]');
 await page.tap('[data-kind=gear]');await page.tap('[data-kind=vest]');await page.tap('[data-kind=gun]');
 await page.tap('[data-sku=shell]');await page.setViewportSize({width:667,height:375});await page.waitForTimeout(400);await snap('market-small');
 await page.tap('[data-exit]');await snap('street-small');
 await page.tap('[data-fast=phone]');await page.tap('#sheet .ios-homebar');
 await page.tap('[data-fast=task]');await page.locator('.storyBoard').waitFor();
 console.log('Store, vehicle order page, phone and tasks OK');
 }
 assert.deepEqual(errors,[])
}finally{await browser.close();server.close()}
