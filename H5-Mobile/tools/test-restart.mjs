// Start on an iPhone-sized screen. Interrupt late in a real startup, then
// create a new tab in the same browser, with no history or window.name.
import {execFile} from 'node:child_process';
import {createRequire} from 'node:module';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFileSync} from 'node:fs';
const {chromium,webkit}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'playwright');
const dir=resolve(process.argv[2]||'web'),engine=process.argv.includes('--webkit')?webkit:chromium;
const server=createServer((req,res)=>{
 const file=req.url.split('?')[0]==='/game.js'?'game.js':'index.html';
 res.setHeader('Content-Type',file==='game.js'?'application/javascript':'text/html;charset=utf-8');
 res.setHeader('Cache-Control','no-store');
 res.end(readFileSync(resolve(dir,file)));
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const url='http://127.0.0.1:'+server.address().port+'/'+(process.argv.includes('--safe')?'?safe=1':'');
let browser;
const trace=process.argv.includes('--trace');
let monitor;
if(trace){
  monitor=execFile('pwsh',['-NoProfile','-Command',
    "while($true){$p=Get-Process -Name WebKitWebProcess -ErrorAction SilentlyContinue | Sort-Object StartTime -Descending | Select-Object -First 1; if($p){[Console]::WriteLine([Math]::Round($p.WorkingSet64/1MB))}; Start-Sleep -Milliseconds 350}"]);
  monitor.stdout.on('data',chunk=>{let n=+chunk.toString().trim();if(Number.isFinite(n)){peak=Math.max(n,peak);current=n}})
}
let peak=0,current=0;
try{
 browser=await engine.launch({...(engine===chromium?{channel:'chrome'}:{}),headless:true});
 const ctx=await browser.newContext({userAgent:'Mozilla/5.0 (iPhone; CPU iPhone OS 16_4 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148',isMobile:true,hasTouch:true,viewport:{width:896,height:414},deviceScaleFactor:2});
 await ctx.addInitScript(()=>{Object.defineProperty(navigator,'deviceMemory',{value:undefined});delete window.DecompressionStream});
 const open=async()=>{
   const p=await ctx.newPage();
   if(trace){
     await p.exposeFunction('traceStage',n=>{console.log('stage',n, 'working set MiB',current,'peak',peak)});
     await p.addInitScript(()=>document.addEventListener('DOMContentLoaded',()=>{
       let prev=0;
       const observe=()=>{const pct=parseInt(document.getElementById('loadPct').textContent);if(pct>prev){window.traceStage(pct);prev=pct}};
       new MutationObserver(observe).observe(document.getElementById('loadPct'),{subtree:true,childList:true});observe()
     }))
   }
   p.on('pageerror',e=>console.error(e.message.slice(0,150)));
   p.on('console',m=>{if(m.type()==='error')console.log(m.text().slice(0,200))});
   p.on('crash',()=>console.log('Renderer crashed'));
   await p.goto(url,{waitUntil:'domcontentloaded',timeout:60000});
   return p
 };
 const status=p=>p.evaluate(()=>({error:window.parkStartIssue,stage:document.getElementById('loading')?.textContent,pct:document.getElementById('loadPct').textContent,guard:window.parkPhoneSafe}));
 const done=async p=>{
   await p.waitForFunction(()=>window.parkStartIssue||document.querySelector('#splash').hidden,null,{timeout:180000});
   const s=await status(p);console.log('Result',s);assert.equal(s.error,undefined);
   const marker=await p.evaluate(()=>window.parkStartJournal?.read());
   if(process.argv.includes('--legacy'))assert.equal(marker,undefined);
   else assert.equal(marker?.r,2);
   const r=await p.locator('#world').boundingBox();
   assert.deepEqual([r.x,r.y,r.width,r.height].map(Math.round),[0,0,896,414]);
   await p.tap('#fireTouch');await p.tap('[data-fast=menu]');
   await p.tap('[data-go="zombie"]');await p.tap('#zPauseBtn');await p.tap('#zResume');
   await p.tap('#fireTouch');console.log('Full window + gameplay and zombie controls passed');
   if(process.argv.includes('--play')){
     const stamp=await p.evaluate(()=>performance.timeOrigin);
     for(let i=1;i<=6;i++){
       await p.tap('#fireTouch');
       await p.waitForTimeout(5000);
       assert.equal(await p.evaluate(()=>performance.timeOrigin),stamp);
       assert.ok(await p.locator('#splash').isHidden());
       console.log('combat',5*i,'s MiB',current,'peak',peak);
     }
   }
 };
 const first=await open();
 if(process.argv.includes('--loss')){
   await done(first);
   const stamp=await first.evaluate(()=>window.parkStartJournal.read());
   await first.close();
   // Reproduce the latest persisted state from before a process death
   // without running the normal pagehide handler in the lost document.
   await ctx.addInitScript(state=>{
     if(location.protocol!=='http:')return;
     localStorage.setItem('park-h5-start-v3:'+location.pathname,JSON.stringify(state))
   },stamp);
   const next=await open();
   const btn=next.locator('#loadRetry[data-resume]');await btn.waitFor({timeout:5000});
   const s=await status(next);console.log('After play interruption',s);
   assert.ok(s.guard&&/游玩中断/.test(s.stage));
   assert.equal(await next.evaluate(()=>!!window.siegeStartup),false);
   await btn.tap();await done(next)
 }else if(process.argv.includes('--normal'))await done(first);
 else{
   await first.waitForFunction(()=>window.parkStartIssue||Number.parseInt(document.getElementById('loadPct').textContent,10)>=93,null,{timeout:180000});
   const s=await status(first);console.log('Interruption',s);assert.equal(s.error,undefined);
   await first.close();
   const next=await open();
   const btn=next.locator('#loadRetry[data-resume]');await btn.waitFor({timeout:5000});
   const state=await status(next);console.log('Recovery',state);
   assert.ok(state.guard&&/9[3-9]%/.test(state.stage));
   assert.equal(await next.evaluate(()=>!!window.siegeStartup),false);
   const stamp=await next.evaluate(()=>performance.timeOrigin);
   await btn.tap();await done(next);
   assert.equal(await next.evaluate(()=>performance.timeOrigin),stamp);
   console.log('Same document recovery after loss of tab history passed')
 }
}finally{if(trace){monitor.kill();console.log('peak web process working set MiB',peak)}await browser?.close();server.close()}
