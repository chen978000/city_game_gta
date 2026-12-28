import {createRequire} from 'node:module';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'playwright');
const browser=await chromium.launch({channel:'chrome',headless:true});
try{
  const page=await browser.newPage({viewport:{width:1280,height:720}});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error')console.log(m.text().slice(0,250))});
  await page.goto(pathToFileURL(resolve('Play.html')).href,{timeout:150000});
  await page.waitForFunction(()=>window.parkStartIssue||document.querySelector('#splash')?.hidden,null,{timeout:180000});
  const status=await page.evaluate(()=>({issue:window.parkStartIssue?.code,title:document.title,start:document.querySelector('#playNow')?.textContent,ms:Math.round(performance.now())}));
  console.log(status);
  assert.equal(status.issue,undefined);
  if(await page.locator('#playNow').isVisible()){
    await page.click('#playNow');
    await page.waitForTimeout(850);
    if(await page.locator('[data-go="unlocked"]').isVisible())await page.click('[data-go="unlocked"]');
  }
  await page.keyboard.press('F3');
  await page.waitForFunction(()=>/\d+\.\d+ FPS/.test(document.getElementById('performanceMeter')?.textContent),null,{timeout:15000});
  const meter=page.locator('#performanceMeter');
  assert.ok(await meter.isVisible());
  console.log((await meter.textContent()).split('\n')[0]);
  await page.keyboard.down('w');
  await page.waitForTimeout(5500);
  await page.keyboard.up('w');
  console.log((await meter.textContent()).split('\n')[0]);
  await page.keyboard.press('F3');
  await meter.waitFor({state:'hidden'});
  await page.keyboard.press('h');
  await page.locator('[data-go="zombie"]').first().waitFor({state:'visible',timeout:9000});
  assert.deepEqual(errors,[]);
  console.log('Offline startup, play, F3 and pause menu passed.')
}finally{await browser.close()}
