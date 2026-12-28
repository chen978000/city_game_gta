// Run against the web-233 output only. No test code is shipped in the bundle.
import {createRequire} from 'node:module';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'playwright');
const browser=await chromium.launch({channel:'chrome',headless:true});
const sdk='https://wstatic-01-ali.233leyuan.com/common/skills/sensitive-word/sdk.js';
const file=resolve('web-233/index.html'),url=pathToFileURL(file).href;
const html=readFileSync(file,'utf8');
assert.equal(html.split(sdk).length,2);
assert.ok(html.indexOf(sdk)<html.lastIndexOf('script.src="game.js"'));
try{
  const page=await browser.newPage({viewport:{width:1280,height:720}});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('requestfailed',r=>{if(r.url()===sdk) console.log('Component load failure',r.failure()?.errorText)});
  const unavailable=process.argv.includes('--unavailable');
  if(unavailable)await page.route(sdk,r=>r.abort());
  await page.goto(url,{timeout:150000});
  const ready=await page.evaluate(()=>typeof window.SensitiveWord233?.validate==='function');
  console.log('Hosted text check available',ready);
  assert.equal(ready,!unavailable);
  await page.waitForFunction(()=>window.parkStartIssue||document.querySelector('#splash')?.hidden,null,{timeout:180000});
  assert.equal(await page.evaluate(()=>window.parkStartIssue?.code),undefined);
  if(await page.locator('#playNow').isVisible()){
    await page.click('#playNow');
    await page.waitForTimeout(700);
    if(await page.locator('[data-go="unlocked"]').isVisible())await page.click('[data-go="unlocked"]');
  }
  await page.keyboard.press('m');
  await page.waitForTimeout(500);
  if(!await page.locator('#mapSearch').count())await page.evaluate(()=>document.getElementById('atlasQuick')?.click());
  console.log('search',await page.locator('#mapSearch').count(),await page.locator('#sheet').innerText().then(s=>s.slice(0,100)));
  await page.locator('#mapSearch').click({timeout:7000});
  const field=page.locator('#roadName'),matches=page.locator('#roadMatches');
  await field.fill('科华南路');
  if(unavailable){
    assert.ok((await matches.innerText()).includes('暂不可用'));
    await page.evaluate(()=>{window.SensitiveWord233={validate(){throw Error('synthetic failure')}}});
    await field.fill('春熙路');await field.press('Enter');
    assert.ok((await matches.innerText()).includes('暂不可用'));
    assert.equal(await matches.locator('button').count(),0);
    assert.deepEqual(errors,[]);
    console.log('Missing and throwing validation API blocked, gameplay started.');
  }else{
  console.log('normal search',await matches.innerText().then(s=>s.slice(0,80)),errors.slice(0,2),await page.evaluate(()=>window.SensitiveWord233.validate('科华南路',{scene:'default',required:true}).ok));
  await matches.locator('button').first().waitFor({state:'visible',timeout:5000});
  const results=await page.evaluate(()=>{
    const f=document.getElementById('roadName'),r=document.getElementById('roadMatches');
    const check=(s,key,scene='default')=>{
      const expected=window.SensitiveWord233.validate(s,{scene,required:true});
      if(key&&expected.reason!==key)return false;
      f.value=s;f.dispatchEvent(new Event('input',{bubbles:true}));
      f.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true}));
      return !r.querySelector('button')&&r.textContent.length>0&&(!s.trim()||!r.textContent.includes(s))&&f.isConnected
    };
    // Exercise a fixed test fixture only. Never log a user's input.
    const text=String.fromCharCode(0x50bb,0x903c);
    const empty=check('   ','empty'),blocked=check(text,'sensitive');
    const property=Object.getOwnPropertyDescriptor(window,'SensitiveWord233');
    if(!property?.configurable)return {empty,blocked,needSeparateFailureCheck:true};
    const failure=api=>{
      Object.defineProperty(window,'SensitiveWord233',{value:api,configurable:true});
      f.value='天府广场';f.dispatchEvent(new Event('input',{bubbles:true}));
      return !r.querySelector('button')&&r.textContent.includes('暂不可用')
    };
    try{return {empty,blocked,missing:failure(undefined),throws:failure({validate(){throw Error('fixture')}})}}
    finally{Object.defineProperty(window,'SensitiveWord233',property)}
  });
  console.log(results);
  assert.ok(results.empty&&results.blocked);
  await field.fill('科华南路');
  await matches.locator('button').first().waitFor({state:'visible',timeout:5000});
  await page.click('#roadClose');
  await page.click('#atlasClose');
  assert.deepEqual(errors,[]);
  console.log('Platform startup, map search, keyboard and recovery passed');
  }
}finally{await browser.close()}
