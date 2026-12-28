import {createRequire} from 'node:module';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'playwright');
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-precise-memory-info']});
try{
 const page=await browser.newPage({viewport:{width:844,height:390},hasTouch:true,isMobile:true,deviceScaleFactor:3,userAgent:'Mozilla/5.0 (Linux; Android 13; wv) AppleWebKit/537.36 Chrome/113.0 Mobile Safari/537.36'});
 const errors=[];
 page.on('pageerror',e=>{errors.push(e.message);console.log('ERROR',e.stack?.slice(0,360))});
 page.on('crash',()=>console.log('CRASH'));
 await page.addInitScript(()=>Object.defineProperty(navigator,'deviceMemory',{value:4}));
 // Test hooks are injected into the intercepted response only.
 const dir=resolve(process.argv[2]||'web');
 const js=readFileSync(resolve(dir,'game.js'),'utf8');
 const key='StreetStart.builtCity()';
 assert.ok(js.includes(key));
 const hook=`(window.inspectCity=()=>({frame,gate,x:player.x,z:player.z,near:StreetPortals.near,active:stat.cells.size,all:stat.bins.size,view:MobileScene.stats(),trip:WorldStream.moving,arrived:lastArrival,long:Longquan.stats(),driving:!!vehicle,racing:!!race,cells:[...stat.cells.keys()].length,loss:stat.loss,sea:bay.g.drawRange.count>0,triangles:renderer.info.render.triangles}),
 window.checkPart=()=>{
  const part=parts.find(o=>!o.dead&&!o.cityProp&&!o.footRails&&!o.litTrack&&o.draw?.length===1&&o.draw[0].B===stat&&o.type==='wall'&&Math.hypot(o.x-player.x,o.z-player.z)<85);
  const row=part.draw[0],before=originalMatrix(row).elements.slice();
  setHidden(part);
  window.readPart=repair=>{
    if(repair){row.B.mesh.setMatrixAt(row.k,originalMatrix(row));part.dead=false}
    const m=M();row.B.mesh.getMatrixAt(row.k,m);
    return part.draw[0]===row&&before.every((v,i)=>v===originalMatrix(row).elements[i])&&(repair?before.every((v,i)=>Math.fround(v)===m.elements[i]):m.elements[0]===0&&m.elements[5]===0&&m.elements[10]===0)
  };
  return window.readPart(false)
 },window.raceScreen=()=>startRace(),window.ridge=()=>{travel('ridge',true);WorldStream.travel(player)},window.town=()=>{travel('town',true);WorldStream.travel(player)},StreetStart.builtCity())`;
 await page.route('**/game.js*',r=>r.fulfill({contentType:'text/javascript',body:js.replace(key,()=>hook)}));
 await page.goto(pathToFileURL(resolve(dir,'index.html')).href);
 await page.waitForFunction(()=>window.inspectCity||window.parkStartIssue,null,{timeout:150000});
 const state=()=>page.evaluate(()=>window.inspectCity?.()||window.parkStartIssue);
 console.log('start',await state());
 assert.equal((await state()).near,true);
 const shot=name=>page.screenshot({path:'dist/'+name+'.png',scale:'css'});
 await page.locator('#fireTouch').waitFor({state:'visible',timeout:15000});
 await shot('start');
 const stats=await page.evaluate(async()=>{
   const start=performance.now();
   let tris=0;
   for(let n=0;n<100;n++){
     await new Promise(requestAnimationFrame);
     tris+=window.inspectCity().triangles
   }
   return {fps:100000/(performance.now()-start),triangles:Math.round(tris/100)}
 });
 console.log('100 frames',stats);
 assert.ok(await page.evaluate(()=>window.checkPart()));
 async function go(id){
   await page.tap('#atlasQuick',{timeout:5000});
   if(id===27)assert.equal(await page.locator('#atlasGuide.portalList').count(),1);
   await shot('list');
   if(!await page.locator('#siteRows').isVisible())await page.tap('#guideOpen',{timeout:4000});
   await page.tap('[data-site="'+id+'"]',{timeout:6000});
   await shot('confirm');
   await page.tap('#travelBtn',{timeout:12000});
   await page.waitForFunction(i=>window.inspectCity().arrived===i&&!window.inspectCity().trip,id,{timeout:15000});
   const s=await state(); console.log('arrived',id,s.x,s.z,s.active,s.all,s.loss);
   assert.ok(s.active<s.all&&s.loss===0);
   await shot('site-'+id)
 }
 await go(27);
 assert.ok(await page.evaluate(()=>window.readPart(false)));
 await go(31);
 assert.ok((await state()).sea);
 await go(0);
 assert.equal((await state()).sea,false);
 assert.ok(await page.evaluate(()=>window.readPart(false)&&window.readPart(true)));
 for(const key of ['ridge','town']){
   const f=await page.evaluate(key=>{window[key]();return window.inspectCity().frame},key);
   await page.waitForFunction(f=>!window.inspectCity().trip&&window.inspectCity().frame>f+30,f,{timeout:35000});
   console.log(key,(await state()).long)
 }
 assert.equal((await state()).long.preview,0);
 await page.evaluate(()=>window.raceScreen());
 await page.tap('[data-go="course0"]',{timeout:7000});
 await page.waitForFunction(()=>window.inspectCity().racing&&window.inspectCity().driving&&window.inspectCity().view.continuous&&!window.inspectCity().trip,null,{timeout:12000});
 console.log('race',await state());
 await shot('race');
 assert.deepEqual(errors,[]);
}finally{await browser.close()}
