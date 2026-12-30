// Four-Wheel Striker · 3-Shot Challenge at Jingrong Sports Pitch + Local News (锦江快讯)
// No permanent canvas, no extra currency/ads/network calls; bounded account-scoped record.
const Striker=(()=>{
 const PITCH_TAG='菁蓉运动场';
 const SHOT_TIME=15,TOTAL_SHOTS=3,INVITE_DIST=46,LEAVE_DIST=70,CLEAR_DIST=3.4;
 let session=null,invited=false,inviteEl=null,hudEl=null,doneEl=null,lastHud='',lastDone='',tickPulse=0;
 const emptyRec=()=>({bestGoals:0,bestRev:0,bestDist:0,plays:0,news:null});
 function sanitizeRec(raw){
  if(!raw||typeof raw!=='object')return emptyRec();
  const bestGoals=Number.isInteger(raw.bestGoals)&&raw.bestGoals>=0&&raw.bestGoals<=3?raw.bestGoals:0;
  const bestRev=Number.isInteger(raw.bestRev)&&raw.bestRev>=0&&raw.bestRev<=bestGoals?raw.bestRev:0;
  const bestDist=Number.isFinite(raw.bestDist)&&raw.bestDist>=0&&raw.bestDist<=200?Math.round(raw.bestDist):0;
  const plays=Number.isSafeInteger(raw.plays)&&raw.plays>=0?raw.plays:0;
  let news=null;
  if(raw.news&&typeof raw.news==='object'&&typeof raw.news.headline==='string'){
   news={
    tag:PITCH_TAG,
    headline:raw.news.headline.slice(0,120),
    goals:Number.isInteger(raw.news.goals)?clamp(raw.news.goals,0,3):0,
    rev:Number.isInteger(raw.news.rev)?clamp(raw.news.rev,0,3):0,
    dist:Number.isFinite(raw.news.dist)?clamp(Math.round(raw.news.dist),0,200):0,
    ts:Number.isFinite(raw.news.ts)?raw.news.ts:0
   }
  }
  return {bestGoals,bestRev,bestDist,plays,news}
 }
 function record(g=guard){
  if(!g)return emptyRec();
  if(!g.striker||typeof g.striker!=='object')g.striker=emptyRec();
  return g.striker
 }
 function restore(raw){return sanitizeRec(raw)}
 function pitch(){
  if(typeof fieldPlay==='undefined'||!Array.isArray(fieldPlay))return null;
  return fieldPlay.find(p=>p.tag===PITCH_TAG)||null
 }
 function polesAlive(p){
  return !!(p&&Array.isArray(p.ends)&&p.ends.length===2&&p.ends.every(e=>Array.isArray(e.poles)&&e.poles.every(a=>!a.dead)))
 }
 function busy(){
  if(!guard||guard.awaitStart||guard.ended||guard.zombie||(typeof Online!=='undefined'&&(Online.active||Online.arena))||race||shootout||viewer||director)return true;
  if(typeof playing==='function'&&playing(guard))return true;
  if(typeof Subway!=='undefined'&&Subway.active?.())return true;
  if(typeof Takeover!=='undefined'&&Takeover.active?.())return true;
  if(typeof RiverSport!=='undefined'&&RiverSport.active?.())return true;
  if(typeof soloUser==='function'&&soloUser()?.workTarget)return true;
  return false
 }
 function actor(){return vehicle||player}
 function ensureInviteEl(){
  if(inviteEl)return inviteEl;
  const el=document.createElement('div');
  el.id='strikerInvite';
  el.className='strikerInvite';
  el.hidden=true;
  el.innerHTML='<div class="stText"><strong>菁蓉运动场 · 四轮前锋</strong><small>今天缺个前锋，你这车行不行？三次开球，车头进完试试倒车。</small></div>'+
   '<div class="stBtns"><button type="button" class="stGo" data-st="go">来三球</button><button type="button" data-st="skip">先跳过</button></div>';
  el.onclick=e=>{
   const b=e.target.closest('button');if(!b)return;
   e.stopPropagation();
   if(b.dataset.st==='go'){hideInvite();start(false)}
   else{invited=true;hideInvite()}
  };
  document.body.appendChild(el);
  inviteEl=el;
  return el
 }
 function hideInvite(){if(inviteEl)inviteEl.hidden=true}
 function ensureHudEl(){
  if(hudEl)return hudEl;
  const el=document.createElement('div');
  el.id='strikerHud';
  el.className='strikerHud';
  el.hidden=true;
  el.innerHTML='<div class="stRow"><b data-st-title>四轮前锋</b><span data-st-dots>○○○</span><span data-st-time>不限时</span><button type="button" data-st-quit>退出</button></div><small data-st-hint></small>';
  el.onclick=e=>{
   if(!e.target.closest('[data-st-quit]'))return;
   e.stopPropagation();
   stop('已退出三球挑战，历史最佳已保留')
  };
  document.body.appendChild(el);
  hudEl=el;
  return el
 }
 function hideHud(){if(hudEl)hudEl.hidden=true;lastHud=''}
 function ensureDoneEl(){
  if(doneEl)return doneEl;
  const el=document.createElement('div');
  el.id='strikerDone';
  el.className='strikerDone';
  el.hidden=true;
  el.onclick=e=>{
   const b=e.target.closest('button');if(!b)return;
   e.stopPropagation();
   const act=b.dataset.stDone;
   if(act==='retry'){hideDone();start(true)}
   else if(act==='leave'){hideDone();stop('')}
  };
  document.body.appendChild(el);
  doneEl=el;
  return el
 }
 function hideDone(){if(doneEl)doneEl.hidden=true;lastDone=''}
 function placeBallCenter(p){
  if(!p?.b)return;
  Object.assign(p.b,{x:p.x,z:p.z,y:.151+(p.turf||0),vx:0,vy:0,vz:0,spin:0,reset:0,cool:.35,age:0,live:false,ox:p.x,oz:p.z})
 }
 function setHint(text,sec=2.6){
  if(!session)return;
  session.hint=text;
  session.hintTimer=sec
 }
 function makeHeadline(goals,rev,dist){
  if(goals===3&&rev>=2)return '菁蓉运动场三球全中，'+rev+' 记倒车破门，门柱都开始怀疑人生。';
  if(goals===3&&rev===1)return '菁蓉运动场新前锋三球全中，其中一脚倒车入网，教练正在研究倒车镜。';
  if(goals===3)return '菁蓉运动场三球全中，最远 '+dist+' 米，今天这台车状态火热。';
  if(goals===2&&rev>=1)return '菁蓉运动场新前锋三次射门进两球，其中 '+rev+' 球用车尾，教练正在研究倒车镜。';
  if(goals===2)return '菁蓉运动场三次射门进两球，最远 '+dist+' 米，差一点帽子戏法。';
  if(goals===1&&rev===1)return '菁蓉运动场进了一记倒车球，车头还在热身，车尾已经打卡上班。';
  if(goals===1)return '菁蓉运动场破门 1 球（最远 '+dist+' 米），手感找回来了，再来一轮试试。';
  return '菁蓉运动场三球未中，贴近中圈对准高亮球门轻推油门直撞试试。'
 }
 function start(fromDone=false){
  const p=pitch();
  if(!p){toast('当前模式暂无菁蓉运动场',2.2);return false}
  if(!polesAlive(p)){toast('球门已损坏，无法开启三球挑战',2.4);return false}
  if(guard?.awaitStart||guard?.ended||(typeof Online!=='undefined'&&(Online.active||Online.arena))||race||shootout){toast('请先结束当前活动再参加挑战',2.2);return false}
  if(typeof playing==='function'&&playing(guard)){toast('请先完成当前战斗挑战',2.2);return false}
  if(typeof soloUser==='function'&&soloUser()?.workTarget){toast('请先完成或取消当前工作订单',2.2);return false}
  const c=actor();
  const d0=hypot(c.x-p.ends[0].x,c.z-p.ends[0].z);
  const d1=hypot(c.x-p.ends[1].x,c.z-p.ends[1].z);
  // Highlight the goal farther from the approaching car so the first line of sight feels natural
  const targetIdx=d1>=d0?1:0;
  invited=true;
  hideInvite();
  hideDone();
  placeBallCenter(p);
  const needClear=!!vehicle&&hypot(vehicle.x-p.x,vehicle.z-p.z)<CLEAR_DIST;
  session={
   pitch:p,targetIdx,
   shotsDone:0,goals:0,revGoals:0,maxDist:0,
   shotLive:false,shotTimer:SHOT_TIME,
   lastCar:false,lastCarRev:false,
   waitClear:needClear,
   hint:vehicle?(needClear?'先驶离中圈，再准备第 1 球':'对准高亮球门，碰球开始第 1 球（倒车进也算）'):'没车也可以先徒步练球，开车撞进计入成绩',
   hintTimer:5,
   results:[],
   phase:'play'
  };
  if(typeof sfx==='function')sfx('chime',.55);
  paintHud();
  return true
 }
 function stop(msg=''){
  if(!session){hideHud();hideDone();return}
  session=null;
  hideHud();
  hideDone();
  if(msg)toast(msg,2.2)
 }
 function reset(){
  session=null;
  invited=false;
  hideInvite();
  hideHud();
  hideDone()
 }
 function finishRound(){
  const s=session;if(!s)return;
  s.phase='done';
  s.shotLive=false;
  s.waitClear=false;
  const r=record();
  const isNew=(s.goals>r.bestGoals)||(s.goals===r.bestGoals&&s.revGoals>r.bestRev);
  const isDistNew=s.maxDist>r.bestDist;
  if(isNew){r.bestGoals=s.goals;r.bestRev=s.revGoals}
  if(isDistNew)r.bestDist=s.maxDist;
  r.plays=(r.plays||0)+1;
  const headline=makeHeadline(s.goals,s.revGoals,s.maxDist);
  r.news={tag:PITCH_TAG,headline,goals:s.goals,rev:s.revGoals,dist:s.maxDist,ts:Date.now()};
  if(typeof saveSoon==='function')saveSoon();
  hideHud();
  const el=ensureDoneEl();
  const marks=s.results.map(x=>x==='rev'?'★倒':x==='goal'?'●进':'○偏').join('　');
  const html='<div class="stCard"><div class="stBadge">锦江快讯 · 菁蓉运动场</div>'+
   '<h3>本次成绩　'+s.goals+' / '+TOTAL_SHOTS+' 球'+(s.revGoals?'（倒车 '+s.revGoals+'）':'')+'</h3>'+
   '<p class="stMarks">'+marks+(s.maxDist?' · 最远 '+s.maxDist+' 米':'')+'</p>'+
   '<p class="stNews">“'+headline+'”</p>'+
   '<small>个人最佳：'+r.bestGoals+'/3 球 · 倒车 '+r.bestRev+' 球 · 最远 '+r.bestDist+' 米'+(isNew?' · 新纪录！':'')+'（已存入手机「同城活动」）</small>'+
   '<div class="stBtns"><button type="button" class="stGo" data-st-done="retry">再来三球</button><button type="button" data-st-done="leave">回街区</button></div></div>';
  if(lastDone!==html){el.innerHTML=html;lastDone=html}
  el.hidden=false;
  if(typeof sfx==='function')sfx('chime',.75)
 }
 function finishShot(outcome,msg){
  const s=session;if(!s||s.phase!=='play')return;
  s.results.push(outcome);
  s.shotsDone++;
  s.shotLive=false;
  s.shotTimer=SHOT_TIME;
  s.lastCar=false;
  s.lastCarRev=false;
  setHint(msg,3.1);
  if(s.shotsDone>=TOTAL_SHOTS){
   finishRound();
   return
  }
  s.waitClear=!!vehicle&&hypot(vehicle.x-s.pitch.x,vehicle.z-s.pitch.z)<CLEAR_DIST;
  paintHud()
 }
 function directionalMiss(p,b){
  const s=session;if(!s)return '超时未进，回中圈准备下一球';
  const e=p.ends[s.targetIdx];
  const {u,v}=p;
  const side=(b.x-e.x)*(-v)+(b.z-e.z)*u;
  const toGoal=e.s*((b.x-e.x)*u+(b.z-e.z)*v);
  if(toGoal<-5)return '球没滚到门前，下次车速再快一点';
  if(abs(side)>2.8)return '偏'+(side>0?'右':'左')+'了，下次微调入球方向';
  return '超时未进，回中圈准备下一球'
 }
 function onTouch(p,motor,isRev){
  const s=session;
  if(!s||s.phase!=='play'||p!==s.pitch)return;
  if(!motor){
   s.lastCar=false;
   s.lastCarRev=false;
   return
  }
  s.lastCar=true;
  s.lastCarRev=!!isRev;
  if(!s.shotLive){
   s.shotLive=true;
   s.shotTimer=SHOT_TIME;
   setHint(isRev?'倒车开球！15 秒内送进高亮球门':'已开球！15 秒内送进高亮球门',2.4)
  }
 }
 function onPost(p){
  const s=session;
  if(!s||s.phase!=='play'||p!==s.pitch)return;
  setHint('撞框了！本球还能补射',2.0)
 }
 function onGoal(p,e,b,dist){
  const s=session;
  if(!s||s.phase!=='play'||p!==s.pitch)return false;
  if(!s.lastCar){
   setHint('步行进球不计入车赛，开车撞球试试',2.6);
   return false
  }
  const target=p.ends[s.targetIdx];
  if(e!==target){
   finishShot('miss','撞进对面球门，算本球失误');
   return true
  }
  const d=Math.max(0,Math.round(dist||0));
  s.goals++;
  if(s.lastCarRev)s.revGoals++;
  s.maxDist=Math.max(s.maxDist,d);
  finishShot(s.lastCarRev?'rev':'goal',(s.lastCarRev?'倒着也能进！　':'球进了！　')+d+' 米');
  return false
 }
 function onOut(p,b){
  const s=session;
  if(!s||s.phase!=='play'||p!==s.pitch)return;
  if(!s.shotLive){setHint('球回到中圈，开车碰球开始本球',2.2);return}
  finishShot('miss',directionalMiss(p,b))
 }
 function onBallReset(p){
  const s=session;
  if(!s||s.phase!=='play'||p!==s.pitch)return;
  if(vehicle&&hypot(vehicle.x-p.x,vehicle.z-p.z)<CLEAR_DIST)s.waitClear=true
 }
 function canTouch(p,motor){
  const s=session;
  if(!s||s.phase!=='play'||p!==s.pitch||!motor)return true;
  return !s.waitClear
 }
 function paintHud(){
  const s=session;
  if(!s||s.phase!=='play'||gate||mutedUI){hideHud();return}
  const el=ensureHudEl();
  const dots=[0,1,2].map(i=>{
   const r=s.results[i];
   if(r==='rev')return '★';
   if(r==='goal')return '●';
   if(r==='miss')return '×';
   return i===s.shotsDone?'◎':'○'
  }).join('');
  const timeText=s.shotLive?Math.ceil(s.shotTimer)+'s':(s.shotsDone===0?'不限时':'待开球');
  const key=dots+'|'+timeText+'|'+s.goals+'|'+s.revGoals+'|'+s.hint;
  if(lastHud!==key){
   lastHud=key;
   const t=el.querySelector('[data-st-title]');
   const d=el.querySelector('[data-st-dots]');
   const tm=el.querySelector('[data-st-time]');
   const h=el.querySelector('[data-st-hint]');
   if(t)t.textContent='四轮前锋　'+s.goals+'/'+TOTAL_SHOTS+(s.revGoals?'（倒'+s.revGoals+'）':'');
   if(d)d.textContent=dots;
   if(tm)tm.textContent=timeText;
   if(h)h.textContent=s.hint||(s.waitClear?'先驶离中圈再开下一球':'对准高亮球门撞球')
  }
  el.hidden=false
 }
 function tick(dt){
  if(!guard||guard.ended||(typeof Online!=='undefined'&&(Online.active||Online.arena))){hideInvite();hideHud();return}
  const p=pitch();
  if(!p){hideInvite();hideHud();return}
  const c=actor();
  const dist=hypot(c.x-p.x,c.z-p.z);
  if(session){
   hideInvite();
   if(session.phase==='done'){
    if(dist>LEAVE_DIST||busy())hideDone();
    return
   }
   if(!polesAlive(p)){stop('球门受损，三球挑战已结束，历史最佳已保留');return}
   if(dist>LEAVE_DIST||race||shootout||(typeof playing==='function'&&playing(guard))){
    stop('已离开挑战，历史最佳已保留');return
   }
   if(session.waitClear&&(!vehicle||hypot(vehicle.x-p.x,vehicle.z-p.z)>=CLEAR_DIST)){
    session.waitClear=false;
    if(!session.shotLive)setHint('第 '+(session.shotsDone+1)+' 球就绪，碰球开始计时',2.2)
   }
   if(session.hintTimer>0){
    session.hintTimer-=dt;
    if(session.hintTimer<=0)session.hint=''
   }
   if(session.shotLive&&!paused&&!hudPause&&!gate&&!document.hidden){
    session.shotTimer-=dt;
    if(session.shotTimer<=0){
     const b=p.b;
     const msg=directionalMiss(p,b);
     placeBallCenter(p);
     finishShot('miss',msg)
    }
   }
   if((tickPulse-=dt)<=0){tickPulse=.12;paintHud()}
   return
  }
  hideHud();
  if(invited||gate||mutedUI||busy()||!polesAlive(p)||dist>INVITE_DIST){hideInvite();return}
  ensureInviteEl().hidden=false
 }
 function draw(){
  const s=session;
  if(!s||s.phase!=='play'||!s.pitch||mutedUI||typeof ring!=='function')return;
  const e=s.pitch.ends[s.targetIdx];
  if(!e)return;
  const pulse=2.8+Math.sin(performance.now()*.006)*.35;
  ring(V(e.x,.12+(s.pitch.turf||0),e.z),pulse,0x55ffb8,.28);
  if(typeof drops!=='undefined'){
   for(const off of [-2.4,0,2.4]){
    const px=e.x-s.pitch.v*off,pz=e.z+s.pitch.u*off;
    drops.add(trs(m1,px,2.55+(s.pitch.turf||0),pz,.22,.22,.22,.2),0x55ffb8,7)
   }
  }
 }
 function isNearPitch(){
  const p=pitch();
  return !!(p&&hypot(actor().x-p.x,actor().z-p.z)<65)
 }
 function summary(){
  return {record:record(),pitch:pitch(),near:isNearPitch()}
 }
 return {pitch,active:()=>session,record,restore,start,stop,reset,onTouch,onPost,onGoal,onOut,onBallReset,canTouch,tick,draw,summary}
})();
