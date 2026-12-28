import {createRequire} from 'node:module';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import {writeFileSync} from 'node:fs';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'playwright');
const browser=await chromium.launch({channel:'chrome',headless:true});
const page=await browser.newPage({userAgent:'Mozilla/5.0 (iPhone; CPU iPhone OS 16_4 like Mac OS X) AppleWebKit/537.36 Chrome/113.0 Mobile Safari/537.36',deviceScaleFactor:3,hasTouch:true,isMobile:true,viewport:{width:844,height:390}});
const c=await page.context().newCDPSession(page);
const result=[];let stage='',prior=-1,mark=Date.now();
page.on('console',msg=>{if(msg.text().startsWith('Stage stats'))console.log(msg.text());else if(msg.text().startsWith('Stage '))stage=msg.text().slice(6);else if(msg.type()==='error')console.log(msg.text().slice(0,150))});
page.on('pageerror',e=>console.error(e.message));
await page.addInitScript(()=>{
 if(location.search.includes('sizes')){
   const refs=[];
   for(const type of ['Uint8Array','Float64Array','Float32Array','Int16Array','Int32Array','Uint32Array','Uint16Array']){
     const orig=window[type];
     window[type]=new Proxy(orig,{construct(Target,args){
       const obj=Reflect.construct(Target,args);
       if(obj.byteLength>=8192&&obj.byteLength===obj.buffer.byteLength){
         refs.push([new WeakRef(obj),obj.byteLength,new Error().stack.split('\n').slice(2,4).map(x=>x.replace(/.*game.js:/,'').split(':')[0]).join('/')])
       }
       return obj
     }})
   }
   window.asmSizes=()=>{
     const work={};
     for(const [weak,bytes,key] of refs)if(weak.deref())work[key]=(work[key]||0)+bytes;
     return work
   }
 }
 Object.defineProperty(navigator,'deviceMemory',{value:undefined});
 const long=[],canvases=new Set();window.readCalls=0;window.readPaths={};
 new PerformanceObserver(entries=>{for(const e of entries.getEntries())if(e.duration>80)long.push([Math.round(e.startTime),Math.round(e.duration)])}).observe({type:'longtask',buffered:true});
 let last='',buffers=0,textures=0;
 const gc=HTMLCanvasElement.prototype.getContext;
 HTMLCanvasElement.prototype.getContext=function(type,...args){
   if(type==='2d'&&!this.measured){canvases.add(new WeakRef(this));this.measured=true}
   return gc.apply(this,[type,...args]);
 };
 const gl=WebGL2RenderingContext.prototype;
 for(const k of ['bufferData','texStorage2D']){
  const f=gl[k];gl[k]=function(...a){
   if(k==='bufferData')buffers+=a[1]?.byteLength||Number(a[1])||0;
   else textures+=a[3]*a[4]*4*(a[1]>1?1.33:1);
   return f.apply(this,a)
  }
 }
 function sample(){
   const pct=document.getElementById('loadPct')?.textContent, txt=document.getElementById('loading')?.textContent?.slice(0,13);
   const v=pct+' '+txt;if(v!==last){console.log('Stage '+v);last=v}
 }
 document.addEventListener('DOMContentLoaded',()=>{sample();new MutationObserver(sample).observe(document.getElementById('loading'),{childList:true,subtree:true})});
 window.sizes=()=>{const canv=[...canvases].map(k=>k.deref()).filter(Boolean).map(c=>[c.width,c.height]).sort((a,b)=>b[0]*b[1]-a[0]*a[1]);return {bufferMB:~~(buffers/1048576),texturesMB:~~(textures/1048576),canvasMB:~~(canv.reduce((n,a)=>n+a[0]*a[1],0)/262144),largest:canv.slice(0,10),long:long.sort((a,b)=>b[1]-a[1]).slice(0,9)}}
});
if(process.argv.includes('--sample')){
 await c.send('HeapProfiler.enable');
 await c.send('HeapProfiler.startSampling',{samplingInterval:32768});
 const {sourceHtml}=await import('../build.mjs');
 const game=Array.from(sourceHtml().matchAll(/<script>([\s\S]*?)<\/script>/g))[1][1];
 writeFileSync('dist/sample.txt',game);
 await page.route('**/game.js',r=>r.fulfill({body:game.replace("if(this.rows)return this.rows;","if(this.rows)return this.rows;if((++window.readCalls&127)===0){const at=new Error().stack.split('\\n').slice(2,4).map(x=>x.replace(/.*game.js:/,'').split(':')[0]).join('/');window.readPaths[at]=(window.readPaths[at]||0)+this.rowCount}").replace('StreetStart.builtCity();',`console.log('Stage stats'+JSON.stringify({parts:parts.length,houses:houses.length,draws:parts.reduce((n,a)=>n+rowCount(a),0),groups:groups.filter(b=>b.cells).map(b=>[b.size,b.cap]),sites:CDPlaces.sites.length}));StreetStart.builtCity();`),contentType:'application/javascript'}));
}
let running=true;
async function log(label=''){
 const m=await c.send('Runtime.getHeapUsage');const row=[Math.round((Date.now()-mark)/100)/10,stage,label, ...['usedSize','totalSize','embedderHeapUsedSize','backingStorageSize'].map(k=>Math.round(m[k]/1048576))];
 result.push(row);
 if(label||row[0]-prior>=1){console.log(row.join(' '));prior=row[0]}
}
async function poll(){while(running){await log();await new Promise(r=>setTimeout(r,180))}}
const sampling=poll();
try{
 await page.goto(pathToFileURL(resolve(process.argv[2]||'web/index.html')).href+(process.argv.includes('--sizes')?'?sizes':process.argv.includes('--safe')?'?safe=1':''),{waitUntil:'domcontentloaded'});
 if(await page.locator('#loadRetry[data-resume]').count())await page.tap('#loadRetry');
 await page.waitForFunction(()=>window.parkStartIssue||document.querySelector('#splash').hidden,null,{timeout:180000});
 running=false;await sampling;
 console.log(await page.evaluate(()=>[window.parkStartIssue,window.sizes()]));
 await log('raw');await c.send('HeapProfiler.collectGarbage');await log('retained');if(process.argv.includes('--sizes'))writeFileSync('dist/size-map.json',JSON.stringify(await page.evaluate(()=>window.asmSizes())));
 console.log(JSON.stringify(await page.evaluate(()=>window.sizes())));
 if(process.argv.includes('--sample')){
  const {profile}=await c.send('HeapProfiler.stopSampling');writeFileSync('dist/alloc.json',JSON.stringify(profile));writeFileSync('dist/paths.json',JSON.stringify(await page.evaluate(()=>window.readPaths)));
 }
 if(process.argv.includes('--snapshot')){
   const chunks=[]; c.on('HeapProfiler.addHeapSnapshotChunk',v=>chunks.push(v.chunk));
   await c.send('HeapProfiler.takeHeapSnapshot',{reportProgress:false});
   writeFileSync('dist/start.heapsnapshot',chunks.join(''));
 }
}finally{running=false;writeFileSync('dist/'+(process.argv[3]||'profile')+'.json',JSON.stringify(result));await browser.close()}
