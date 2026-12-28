// Run from this project after npm run build:h5. Scope the hook to this
// isolated browser only. Play.html on disk stays byte-for-byte unchanged.
import {createRequire} from 'node:module';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';

const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'playwright');
const width=Number(process.argv[2]||1920),height=Math.round(width*9/16);
const duration=Number(process.argv[3]||10)*1000;
const url=pathToFileURL(resolve('Play.html')).href;
const code=readFileSync('Play.html','utf8');
const browser=await chromium.launch({channel:'chrome',headless:true});
const errors=[];

function install(){
  const gl=renderer.getContext(),gpu=gl.getExtension('WEBGL_debug_renderer_info');
  window.scenarios={
    info:()=>({renderer:gpu&&gl.getParameter(gpu.UNMASKED_RENDERER_WEBGL),viewport:[W,H],startupMs:Math.round(performance.now())}),
    play(){
      if(gate==='pause')resumeUnlocked();
      guard.touring=true
    },
    race(){runRace(0);return !!race},
    zombie(){startZombieMode();return guard.zombie},
    part(){
      const part=parts.find(o=>!o.dead&&!o.cityProp&&!o.footRails&&!o.litTrack&&o.draw?.length===1&&o.draw[0].B===stat&&o.type==='wall'&&Math.hypot(o.x-player.x,o.z-player.z)<85);
      const row=part.draw[0],original=originalMatrix(row).elements.slice(),m=M();
      setHidden(part);
      row.B.mesh.getMatrixAt(row.k,m);
      const hidden=m.elements[0]===0&&m.elements[5]===0&&m.elements[10]===0;
      row.B.mesh.setMatrixAt(row.k,originalMatrix(row));part.dead=false;
      row.B.mesh.getMatrixAt(row.k,m);
      return hidden&&original.every((v,i)=>Math.fround(v)===m.elements[i])
    },
    async measure({name,ms}){
      // Exercise the real blast, rubble, smoke and structural simulation.
      // Pick the addresses before timing. Include every subsequent blast.
      const targets=[];
      if(name==='demolition'){
        const f=forward(player.a,0);
        for(const o of parts){
          if(o.dead||o.type!=='wall'||!o.draw?.length||o.y<1||o.y>10)continue;
          const x=o.x-player.x,z=o.z-player.z,d=x*x+z*z;
          if(d<11**2||d>48**2||x*f.x+z*f.z<.7*Math.sqrt(d))continue;
          if(targets.every(p=>(p.x-o.x)**2+(p.z-o.z)**2>5**2))targets.push(V(o.x,o.y,o.z));
          if(targets.length===4)break
        }
      }
      let blasts=0,peakRubble=0;
      const next=()=>new Promise(r=>requestAnimationFrame(r));
      await next();
      const begin=performance.now(),initial=frame,start=vehicle||player,ox=start.x,oz=start.z;
      let seen=initial,prev=begin,maxEnemies=0,minClip=Infinity,tris=0,calls=0,now=begin;
      const intervals=[];
      do{
        if(blasts<targets.length&&now-begin>=blasts*1300)detonate(targets[blasts++]);
        peakRubble=Math.max(peakRubble,rubble.length);
        await next();now=performance.now();
        if(seen===frame)continue;
        intervals.push(now-prev);prev=now;seen=frame;
        maxEnemies=Math.max(maxEnemies,monsters.length);
        minClip=Math.min(minClip,guard?.clip??Infinity);
        tris+=renderer.info.render.triangles;calls+=renderer.info.render.calls;
      }while(now-begin<ms);
      const frames=intervals.length,current=vehicle||player;
      intervals.sort((a,b)=>a-b);
      return {name,seconds:+((now-begin)/1000).toFixed(2),frames,renders:frame-initial,
        fps:+(1000*frames/(now-begin)).toFixed(1),p95ms:+(intervals[Math.floor(.95*frames)]||0).toFixed(1),
        over50ms:intervals.filter(x=>x>50).length,triangles:Math.round(tris/frames),calls:Math.round(calls/frames),
        renderSize:[canvas.width,canvas.height],travelM:Math.round(Math.hypot(current.x-ox,current.z-oz)),
        maxEnemies,minClip,blasts,peakRubble,gate,paused,zombie:!!guard?.zombie,racing:!!race?.started}
    }
  }
}

try{
  const page=await browser.newPage({viewport:{width,height}});
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error')console.error(m.text().slice(0,260))});
  const hook='StreetStart.builtCity()';
  assert.ok(code.includes(hook));
  await page.route('**/Play.html',r=>r.fulfill({contentType:'text/html; charset=utf-8',body:code.replace(hook,()=>'('+install.toString()+')(),'+hook)}));
  await page.goto(url,{timeout:150000});
  await page.waitForFunction(()=>window.scenarios||window.parkStartIssue,null,{timeout:180000});
  console.log(JSON.stringify(await page.evaluate(()=>window.scenarios?.info()||window.parkStartIssue)));
  const measure=async(name,ms=duration)=>{
    const r=await page.evaluate(q=>window.scenarios.measure(q),{name,ms});
    console.log(JSON.stringify(r));
    assert.ok(r.frames&&r.gate===''&&!r.paused,name+' was interrupted');
    return r
  };
  await page.evaluate(()=>window.scenarios.play());
  await measure('startup',3000);
  await measure('D4');
  assert.ok(await page.evaluate(()=>window.scenarios.part()),'wall hide/restore');
  console.log('Wall transform hide/restore passed');
  if(process.argv.includes('--stress')){
    const damage=await measure('demolition',8000);
    assert.ok(damage.blasts&&damage.peakRubble>0);
    await page.keyboard.down('w');
    const walk=await measure('walk',5000);
    await page.keyboard.up('w');
    assert.ok(walk.travelM>0);
  }
  assert.ok(await page.evaluate(()=>window.scenarios.race()));
  await page.keyboard.down('w');
  const drive=await measure('drive');
  await page.keyboard.up('w');
  assert.ok(drive.racing&&drive.travelM>5);
  assert.ok(await page.evaluate(()=>window.scenarios.zombie()));
  await page.mouse.move(width/2,height/2);
  await page.mouse.down();
  const combat=await measure('zombie');
  await page.mouse.up();
  assert.ok(combat.zombie&&combat.maxEnemies>0&&combat.minClip<8);
  assert.deepEqual(errors,[]);
}finally{await browser.close()}
