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
    null, { timeout: 270000 });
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
   body:code.replace(hook,()=>'(window.economy=()=>({guard,player,cargo,dropAt,CrownWalk,tool,gate,Online,Pack,FieldNet,streetShot,canBreakScene,takeGear,soloGuns,hasNova,claimCrown})), '+hook)}));
 await page.goto(url);await ready(page);


 await page.tap('[data-fast=fold]');
 assert.equal(await page.locator('[data-fast=store]').isVisible(),false);
 await page.evaluate(()=>window.economy().Online.spendSolo(-1,'check'));
 await page.waitForTimeout(400);
 assert.equal(await page.locator('[data-fast=store]').isVisible(),false);
 await page.tap('[data-fast=fold]');
 await page.evaluate(()=>{
   const {guard:g,player,dropAt}=window.economy();
   g.phase='loot';g.done=1;g.crowns=0;
   const p=g.prizeBox=dropAt({...player,x:player.x+12},'crown',1);p.path='pulse';p.age=5
 });
 await page.waitForTimeout(500);
 await page.tap('#crownRoute');
 await page.evaluate(()=>{const w=window.economy().CrownWalk;w.step(1,0,.016);if(w.active)throw Error('Manual steering did not cancel')});
 await page.tap('#crownRoute');
 for(let i=0;i<12;i++){
 await page.waitForTimeout(900);
 const pos=await page.evaluate(()=>{const {player:p,guard:g,CrownWalk:w}=window.economy();return [p.x,p.y,p.z,g.prizeBox?.x,g.prizeBox?.y,g.prizeBox?.z,w.active,g.crowns,document.querySelector('#crownRoute').textContent]});
 console.log(pos);if(pos[7])break
 }
 assert.equal(await page.evaluate(()=>window.economy().guard.crowns),1);
 console.log('fold and chest OK');
 const before=await page.evaluate(()=>{
   const {guard:g,Online,Pack}=window.economy();
   Online.spendSolo(-1000,'test');Pack.shopSolo('gun','pulse');
   g.unlocked.orbit=6;g.leases={orbit:Date.now()+120000};
   g.cityHomes.push('parkc');g.cityGarage[6]={hp:100,fuel:99,color:0x123456};
   Online.storyEvent('walk',50);Online.saveSoon();
   return [Online.solo.cash,g.unlocked.pulse,g.mainLedger.city.i]
 });
 await page.waitForTimeout(400);
 console.log('saved',before,await page.evaluate(()=>Object.keys(localStorage)));
 await page.reload();console.log('reloading');
 await page.waitForFunction(()=>document.querySelector('#loadRetry[data-resume]')||document.querySelector('#splash')?.hidden,null,{timeout:180000});
 if(await page.locator('#loadRetry[data-resume]').isVisible())await page.tap('#loadRetry');
 const timer=setInterval(async()=>{try{console.log(await page.evaluate(()=>[document.querySelector('#splash')?.innerText.slice(-150),window.parkStartIssue?.code,document.hidden,!!window.economy]))}catch{}},25000);
 try{await ready(page)}finally{clearInterval(timer)}
 const after=await page.evaluate(()=>{
   const {guard:g,Online}=window.economy();
   if(g.unlocked.orbit)throw Error('Trial persisted as purchase');return [Online.solo.cash,g.unlocked.pulse,g.mainLedger.city.i,g.cityHomes[0],g.cityGarage[6]?.fuel]
 });
 assert.deepEqual(after,[...before,'parkc',99]);console.log('save restored',after);
 await page.tap('[data-fast=task]');assert.equal(await page.locator('.storyBoard nav button').count(),5);
 await page.screenshot({path:'dist/story-380.png',scale:'css'});

 assert.deepEqual(errors,[])
}finally{await browser.close();server.close()}
