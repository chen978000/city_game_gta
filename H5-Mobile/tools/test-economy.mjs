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
 const state=()=>page.evaluate(()=>{
   const {guard:g,tool,gate,Online,hasNova}=window.economy();
   return [g.slot,tool,Object.keys(g.unlocked),hasNova(g),gate,Online.solo?.cash]
 });
 console.log('start',await state());
 assert.deepEqual((await state()).slice(0,4),[4,3,[],false]);
 assert.equal((await state())[5],100);
 const allowed=await page.evaluate(()=>{
   const {streetShot,canBreakScene,soloGuns}=window.economy();
   return Object.keys(soloGuns).filter(k=>canBreakScene(streetShot(k==='nova'?'shell':k)))
 });
 assert.deepEqual(allowed,['shell','rift','orbit','nova']);
 await page.tap('[data-fast=menu]');await page.tap('[data-go="story"]');
 await page.setViewportSize({width:667,height:375});
 await page.waitForTimeout(450);
 await page.screenshot({path:'dist/story-mobile.png',scale:'css'});
 assert.ok(await page.evaluate(()=>[[35,326],[635,280]].every(([x,y])=>document.elementFromPoint(x,y)?.closest('.storyBoard'))));
 await page.tap('[data-ch="7"]');
 assert.match(await page.locator('.storyBoard aside').innerText(),/完成前章解锁/);
 await page.setViewportSize(viewport);
 await page.evaluate(()=>window.economy().Online.storyEvent('walk',50));await page.tap('[data-liveonly]');await page.tap('[data-start]');
 await page.tap('#lifeDialNext');
 await page.waitForFunction(()=>window.economy().Online.solo.cash===305,null,{timeout:45000});
 await page.evaluate(()=>{const {Online}=window.economy();Online.close()});
 await page.tap('[data-fast=menu]');await page.tap('[data-go="story"]');
 assert.equal((await state())[5],305);
 await page.tap('[data-start]');
 assert.equal(await page.locator('[data-video]').count(),0);
 assert.equal(await page.locator('[data-sku]').count(),12);
 await page.tap('[data-sku=pulse]');await page.tap('[data-buy]');await page.tap('[data-buy]');
 console.log('purchase',await state());
 assert.deepEqual((await state()).slice(0,3),[0,0,['pulse']]);assert.equal((await state())[5],305);
 const check=await page.evaluate(()=>{
   const {guard:g,takeGear,Online,Pack}=window.economy();
   const cash=Online.solo.cash;
   takeGear(g,'rapid',3);takeGear(g,'pulse',2);
   Pack.shopSolo('gun','pulse');
   return [Online.solo.cash-cash,g.unlocked.pulse,!!g.unlocked.rapid]
 });
 assert.deepEqual(check,[300,2,false]);
 await page.tap('[data-exit]');
 const progression=await page.evaluate(()=>{
   const {Online,guard:g}=window.economy(),cash=Online.solo.cash;
   const ledger=g.mainLedger.city;
   const events=['mob','drive','site','takeout','vest','boss','box','sell','courier','takeout','drive','driver','courier','sell','takeout','driver','hunt','race','drive','car','driver','tune','race','drive','courier','race','race','mob','courier','hunt','driver','mob','heavy','takeout','hunt','mob','hunt','site','drive','courier','race','home','driver','mob','hunt','race','final'];
   for(const event of events)Online.storyEvent(event,5000);
   Online.storyEvent('final');
   return [ledger.i,Online.solo.cash-cash,ledger.title]
 });
 assert.deepEqual(progression,[50,115600,'街区新人']);
 await page.tap('[data-fast=menu]');await page.tap('[data-go="zombie"]');
 console.log('zombie',await state());
 assert.deepEqual((await state()).slice(0,4),[4,3,['pulse'],false]);
 const siege=await page.evaluate(()=>{
   const {Online,guard:g}=window.economy(),cash=Online.solo.cash;
   for(let i=0;i<23;i++)Online.storyEvent('kill');
   return [g.mainLedger.siege.i,Online.solo.cash-cash]
 });
 assert.deepEqual(siege,[3,3500]);
 await page.tap('#zPauseBtn');await page.tap('[data-go="story"]');
 await page.tap('[data-back]');await page.tap('[data-go="zshop"]');
 await page.tap('[data-sku=nova]');assert.equal(await page.locator('[data-buy]').isDisabled(),false);
 await page.evaluate(()=>window.economy().Online.spendSolo(-320000,'test'));
 await page.evaluate(()=>window.economy().FieldNet.open('kit',false,'guns'));
 await page.tap('[data-sku=nova]');await page.tap('[data-buy]');await page.tap('[data-buy]');
 assert.equal((await state())[3],true);
 assert.deepEqual(errors,[]);console.log('Economy OK')
}finally{await browser.close();server.close()}
