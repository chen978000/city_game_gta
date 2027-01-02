// 首局 5 分钟开局导演：只在新档的单人街区出现，沿着主线前六章逐步给出一个明确动作。
// 所有进度都读取主线台账与实时位置，不额外发钱、不改奖励；旧档自动视为已完成。
const Guide=(()=>{
 const STEPS=[
  {id:'walk',ch:0,title:'先走起来',text:'跟着地上的金色光圈往前走，步行 50 米',btn:'',count:50,unit:'米'},
  {id:'sell',ch:1,title:'打第一通电话',text:'点下面按钮打开电话名单，再点「下一通」拨号，等通话结束自动到账',btn:'打开电话 · 电话销售',count:1,unit:'通'},
  {id:'gun',ch:2,title:'买一把防身手枪',text:'打开商城，已选中「微光手枪」，连点两次金色按钮：购买 → 确认购买',btn:'打开商城买手枪',count:1,unit:'把'},
  {id:'mob',ch:3,title:'击退第一波异兽',text:'点下面按钮直接开战，也可以点顶部的「异动」图标',btn:'立即开战',count:3,unit:'只'},
  {id:'drive',ch:4,title:'开车兜一圈',text:'跟着光圈走到闪光车辆旁上车，沿街累计驾驶 500 米',btn:'',count:500,unit:'米'},
  {id:'site',ch:5,title:'回到软件园 D4 打卡',text:'跟着金色光柱走回软件园 D4 大楼门口',btn:'地图导航',count:1,unit:'处'}
 ];
 let ready=false,hud=null,refs=null,cardStep=-1,lastText='',lastBtn='',lastBar=-1,lastVal='';
 let active=false,step=-1,world=null,crumb=null,car=null,carClock=0,pulsed=[],pulseClock=0;
 let waitNoted=false,finished=null;
 function ensureUI(){
  if(ready||typeof document==='undefined')return;
  ready=true;
  hud=document.createElement('div');
  hud.id='guideHud';hud.hidden=true;
  document.body.appendChild(hud);
  const stop=e=>e.stopPropagation();
  hud.addEventListener('pointerdown',stop);
  hud.addEventListener('click',e=>{
   stop(e);
   const b=e.target.closest('button');if(!b)return;
   if(b.classList.contains('gdSkip'))return skip();
   if(b.classList.contains('gdGo'))return act();
  });
 }
 function markFresh(g){
  if(!g.mainLedger)g.mainLedger={};
  if(g.mainLedger.guide)return g.mainLedger.guide;
  const city=g.mainLedger.city||{};
  const progressed=(city.i|0)>0||(city.n|0)>0||Object.keys(g.cityGarage||{}).length>0||(g.cityHomes||[]).length>0||
   Object.keys(soloGuns||{}).some(k=>g.unlocked?.[k]&&!g.leases?.[k])||
   ((g.daily&&g.daily.totalDone)|0)>0||(g.titles?.owned||[]).length>0||(g.chests?.opened|0)>0;
  return g.mainLedger.guide={v:1,done:progressed,skip:false}
 }
 function ensureRefs(){
  ensureUI();
  if(!hud)return;
  if(!hud.innerHTML)hud.innerHTML='<div class="gdHead"><span class="gdStep"></span><button type="button" class="gdSkip">跳过引导</button></div>'+
   '<strong class="gdTitle"></strong><p class="gdText"></p>'+
   '<div class="gdMeter"><i><b></b></i><span class="gdValue"></span></div>'+
   '<button type="button" class="gdGo" hidden></button>';
  refs=refs||{
   step:hud.querySelector('.gdStep'),title:hud.querySelector('.gdTitle'),text:hud.querySelector('.gdText'),
   bar:hud.querySelector('.gdMeter b'),val:hud.querySelector('.gdValue'),btn:hud.querySelector('.gdGo')
  };
 }
 function clearPulse(){
  for(const el of pulsed)el.classList.remove('guidePulse');
  pulsed=[];
 }
function hideHud(){
 if(hud&&!hud.hidden)hud.hidden=true;
 cardStep=-1;lastText='';lastBtn='';lastBar=-1;lastVal='';
}
function shutdown(){
 active=false;step=-1;world=null;crumb=null;car=null;waitNoted=false;
 hideHud();clearPulse();
}
 function skip(){
  const g=guard;if(!g)return;
  const gd=markFresh(g);gd.skip=true;
  shutdown();
  if(typeof toast==='function')toast('已跳过开局引导，主线任务仍可继续',2.8);
  if(typeof saveSoon==='function')saveSoon();
 }
 function finish(g,gd){
  gd.done=true;
  shutdown();
  if(typeof sfx==='function')sfx('chime');
  if(typeof toast==='function')toast('开局引导完成！继续跟着主线任务变强吧',3.4);
  if(typeof saveSoon==='function')saveSoon();
  finished=sim;
 }
 function act(){
  const g=guard;if(!g||step<0||gate)return;
  if(typeof bootSound==='function')bootSound();
  if(step===1)return goChapter('sell');
  if(step===2)return typeof market==='function'?market('gun','全部','pulse'):goChapter('gun');
  if(step===3){
   if(g.phase==='ready'){g.nextIn=0;return goChapter('mob')}
   if(g.phase==='loot')return CrownWalk.toggle();
   return
  }
  if(step===5)return goChapter('site');
 }
 function groundY(x,z,c){
  const ref=(c?c.y:player.y)+1.2;
  let y=floorAt(x,ref,z,.24);
  if(!isFinite(y)||abs(y-ref)>9)y=typeof terrainDeck==='function'?terrainDeck(x,z,ref):0;
  return isFinite(y)?y:0;
 }
 function nearestCar(c){
  let best=null,bestScore=Infinity;
  for(const v of cars){
   if(!v||v===vehicle||v.dead||v.policeAI||v.rig||v.support>=2)continue;
   if(abs(v.y-c.y)>4.2)continue;
   const d=hypot(v.x-c.x,v.z-c.z);
   if(d>110)continue;
   const moving=abs(v.sp||0)>1.6;
   const score=d+(moving?55:0);
   if(score<bestScore){bestScore=score;best=v}
  }
  return best;
 }
 function tick(dt){
  const g=guard,u=typeof soloUser==='function'?soloUser():null;
  if(!g||!u||g.zombie||me||inArena||g.awaitStart||g.ended){if(active)shutdown();else hideHud();return}
  if(g.jz?.trip||g.jz?.incoming||player.stool?.p?.home||(typeof Jingzhou!=='undefined'&&Jingzhou.walking)){shutdown();return}
  ensureRefs();
  const gd=markFresh(g);
  if(gd.done||gd.skip){if(active)shutdown();return}
  const s=storyState(g);
  if((s.i|0)>=6){finish(g,gd);return}
  const next=clamp(s.i|0,0,STEPS.length-1);
  if(next!==step){
   step=next;crumb=null;car=null;carClock=0;waitNoted=false;
   if(step===3&&g.phase==='ready'&&g.nextIn) g.nextIn=0;
   lastBtn='';
  }
  active=true;
  const c=vehicle||player;
  world=null;
  if(step===0){
   const p=player;
   if(!crumb||hypot(p.x-crumb.x,p.z-crumb.z)<2.2||hypot(p.x-crumb.x,p.z-crumb.z)>24){
    crumb={x:p.x+sin(p.a)*10,z:p.z-cos(p.a)*10};
   }
   world={x:crumb.x,z:crumb.z,label:'跟着光圈走',r:2.1,color:'#ffd23f'};
  }else if(step===3){
   if(g.phase==='ready'&&g.nextIn!==0)g.nextIn=0;
  }else if(step===4){
   if(vehicle){
    if(!crumb||hypot(vehicle.x-crumb.x,vehicle.z-crumb.z)<6||hypot(vehicle.x-crumb.x,vehicle.z-crumb.z)>60){
     crumb={x:vehicle.x+sin(vehicle.a)*26,z:vehicle.z-cos(vehicle.a)*26};
    }
    world={x:crumb.x,z:crumb.z,label:'沿路继续开',r:2.9,color:'#7ee8ff'};
   }else{
    carClock-=dt;
    if(!car||car.dead||car===vehicle||car.policeAI){car=null;carClock=0}
    if(carClock<=0){
     carClock=.6;
     if(!car||hypot(car.x-c.x,car.z-c.z)>70)car=nearestCar(c);
     else{
      const better=nearestCar(c);
      if(better&&hypot(better.x-c.x,better.z-c.z)+6<hypot(car.x-c.x,car.z-c.z))car=better;
     }
    }
    if(car)world={x:car.x,z:car.z,label:'上车',r:2.6,color:'#ffd23f',car};
   }
  }else if(step===5){
   world={x:courtStart.x,z:courtStart.z,label:'软件园 D4',r:3.2,color:'#8fffb0'};
  }
  updateCard(step,g,s);
  updatePulses(step,g,s);
 }
 function updateCard(step,g,s){
  const cfg=STEPS[step];
  const hide=!!gate||!!paused||!!mutedUI||!!viewer||!!director||!!race||!!shootout||!!playing(g)||guard.ended||guard.awaitStart||
   (typeof Takeover!=='undefined'&&Takeover.active())||(typeof Subway!=='undefined'&&Subway.active())||(typeof CrownWalk!=='undefined'&&CrownWalk.active);
  waitNote(step);
  if(hide||!hud){hideHud();if(step>=0)cardStep=-1;return}
  const c=vehicle||player;
  let progress=0,val='';
  if(step===5){
   const dist=round(blip(c,courtStart));
   progress=clamp(1-dist/160,0,1);
   val=dist<=12?'就在门口':dist+' 米';
  }else{
   const cur=min(cfg.count,step===0||step===4?floor(s.n):s.n);
   progress=clamp(cur/cfg.count,0,1);
   val=cur+' / '+cfg.count+' '+cfg.unit;
  }
  let text=cfg.text;
  if(step===4&&vehicle)text='沿蓝色光圈继续开，累计驾驶 500 米';
  let btn=cfg.btn;
  if(step===4){
   const dist=car?round(blip(c,car)):999;
   btn='';
   if(!vehicle)text=car?('跟着光圈走到 '+dist+' 米外的车旁，靠近后上车驾驶'):'沿着街道找一辆路边车辆，靠近后上车驾驶';
  }
  if(cardStep!==step){
   cardStep=step;lastBtn=null;
   refs.step.textContent='开局引导 '+(step+1)+' / '+STEPS.length;
   refs.title.textContent=cfg.title;
   lastVal='';lastText='';
  }
  if(text!==lastText){lastText=text;refs.text.textContent=text}
  const pct=round(progress*100);
  if(pct!==lastBar){lastBar=pct;refs.bar.style.width=pct+'%'}
  if(val!==lastVal){lastVal=val;refs.val.textContent=val}
  if(btn!==lastBtn){
   lastBtn=btn;
   if(btn){refs.btn.hidden=false;refs.btn.textContent=btn}
   else refs.btn.hidden=true
  }
  if(hud.hidden)hud.hidden=false;
  const press=hud.classList.contains('gdPulse');
  if(!press)hud.classList.add('gdPulse');
  waitNote(step);
 }
 function waitNote(step){
  if(step!==1){waitNoted=false;return}
  if(gate!=='phone'||waitNoted)return;
  if(!document.getElementById('lifeDialNext'))return;
  waitNoted=true;
  if(typeof phoneToast==='function')phoneToast('点「下一通」开始拨号，等待通话结束自动到账',4200);
 }
 function updatePulses(step,g,s){
  const now=performance.now();
  if(now<pulseClock)return;
  pulseClock=now+70;
  const want=[];
  if(step===1&&gate==='phone'&&typeof title!=='undefined'&&title==='电话销售'){
   const b=document.getElementById('lifeDialNext');if(b)want.push(b);
  }
  if(step===2&&gate==='pause'){
   const market=document.querySelector('#sheet .cityMarket');
   if(market){
    if(g.unlocked&&g.unlocked.pulse){const exitBtn=market.querySelector('[data-exit]');if(exitBtn)want.push(exitBtn)}
    else{const b=market.querySelector('[data-buy]:not([disabled])');if(b)want.push(b)}
   }
  }
  if(step===3&&gate==='pause'){
   const exitBtn=document.querySelector('#sheet .cityMarket [data-exit]');if(exitBtn)want.push(exitBtn);
  }
  if(!gate){
   if(step===2){const b=document.querySelector('#quickCity [data-fast="store"]');if(b)want.push(b)}
   if(step===3&&g.phase==='ready'){const b=document.querySelector('#quickCity [data-fast="wave"]');if(b)want.push(b)}
  }
  for(const el of pulsed)if(!want.includes(el))el.classList.remove('guidePulse');
  for(const el of want)if(!el.classList.contains('guidePulse'))el.classList.add('guidePulse');
  pulsed=want;
 }
 function mark(d){
  if(!active||!world)return;
  const c=vehicle||player;
  const tx=world.x,tz=world.z;
  const gy=groundY(tx,tz,c);
  const base=projected(tx,gy+.06,tz),topP=projected(tx,gy+7,tz),tag=projected(tx,gy+3.1,tz);
  const dist=round(blip(c,{x:tx,z:tz}));
  if(!isFinite(base.x)||!isFinite(base.y)||base.behind){
   offPin({x:tx,z:tz},c,world.color||'#ffd23f',.92,world.label+' '+dist+' m');return
  }
  if(dist<95){
   const r=world.r||2.4,N=18;
   d.save();d.lineJoin='round';
   d.beginPath();
   for(let i=0;i<N;i++){
    const a=i/N*TAU+sim*.5;
    const p=projected(tx+cos(a)*r,gy+.05,tz+sin(a)*r);
    if(!isFinite(p.x)||!isFinite(p.y))continue;
    if(i===0)d.moveTo(p.x,p.y);else d.lineTo(p.x,p.y)
   }
   d.closePath();d.fillStyle='rgba(255,211,64,.16)';d.fill();
   d.strokeStyle='rgba(255,222,96,.96)';d.lineWidth=clamp(38/max(dist,4),2,4.5);d.stroke();
   const r2=r*(.6+.08*sin(sim*4.2));
   d.beginPath();
   for(let i=0;i<N;i++){
    const a=i/N*TAU-sim*.95;
    const p=projected(tx+cos(a)*r2,gy+.06,tz+sin(a)*r2);
    if(!isFinite(p.x)||!isFinite(p.y))continue;
    if(i===0)d.moveTo(p.x,p.y);else d.lineTo(p.x,p.y)
   }
   d.closePath();d.strokeStyle='rgba(255,247,205,.95)';d.lineWidth=2.1;d.setLineDash([7,5]);d.stroke();d.setLineDash([]);
   const w0=clamp(150/max(dist,6),3,11);
   const grad=d.createLinearGradient(base.x,base.y,topP.x,topP.y);
   grad.addColorStop(0,'rgba(255,211,64,.52)');grad.addColorStop(.55,'rgba(255,211,64,.2)');grad.addColorStop(1,'rgba(255,211,64,0)');
   d.beginPath();d.moveTo(base.x-w0,base.y);d.lineTo(base.x+w0,base.y);d.lineTo(topP.x+w0*.24,topP.y);d.lineTo(topP.x-w0*.24,topP.y);d.closePath();
   d.fillStyle=grad;d.fill();
   d.restore()
  }
  const bob=sin(sim*5)*3;
  if(tag.in&&tag.x>46&&tag.x<W-46&&tag.y>64&&!tag.behind){
   const ax=clamp(tag.x,64,W-64),ay=clamp(tag.y+bob,56,H-96);
   d.fillStyle=world.color||'#ffd23f';d.strokeStyle='#221703';d.lineWidth=2.2;
   d.beginPath();d.moveTo(ax,ay+11);d.lineTo(ax-11,ay-2);d.lineTo(ax-4.5,ay-2);d.lineTo(ax-4.5,ay-13);
   d.lineTo(ax+4.5,ay-13);d.lineTo(ax+4.5,ay-2);d.lineTo(ax+11,ay-2);d.closePath();d.fill();d.stroke();
   worldText(world.label+' · '+dist+' m',ax,clamp(ay-21,38,H-60),'#ffe37a',15)
  }else{
   offPin({x:tx,z:tz},c,world.color||'#ffd23f',.9,world.label+' '+dist+' m')
  }
 }
 function reset(){shutdown()}
 function snapshot(){
  const g=guard,gd=g?markFresh(g):null;
  return {active,step,world:world?{x:world.x,z:world.z,label:world.label}:null,done:!!gd?.done,skip:!!gd?.skip,finished}
 }
 return {tick,mark,reset,snapshot,skip,act,get active(){return active},get step(){return step}}
})();
