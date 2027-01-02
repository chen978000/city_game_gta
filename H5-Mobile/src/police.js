// City-wide police response for the single-player street.
// One case at a time: report -> dispatch -> stop -> pursuit / firefight -> search -> closed.
// All positions, timers and damage are driven by the same simulation clock as the street.
const Police=(()=>{
 const STAGE_LABEL={dispatch:'警方出警',stop:'警方拦停',pursuit:'警方追捕',firefight:'警方交火',search:'警方搜索'};
 const TIER_CARS=[1,2,3],LOST_CLOSE=[12,20,30];
 let state=null,pendingRestore=null;
 let uiReady=false,hud=null,btn=null,fade=null,lastHud='';
 let held=false,keyHeld=false,closeTimer=0,arrestTimer=0;
 const recentHits=new WeakMap();
 function typ(e){const t=e?.target;return !!t&&(t.tagName==='INPUT'||t.tagName==='TEXTAREA'||t.isContentEditable)}
 function canRun(){
  if(typeof guard==='undefined'||!guard||typeof player==='undefined')return false;
  if(typeof Online!=='undefined'&&(Online.active||Online.arena))return false;
  if(guard.awaitStart||guard.ended||guard.zombie)return false;
  if(typeof race!=='undefined'&&race)return false;
  if(typeof shootout!=='undefined'&&shootout)return false;
  if(typeof Takeover!=='undefined'&&Takeover.active())return false;
  if(typeof Subway!=='undefined'&&Subway.active())return false;
  if(typeof CampusCS!=='undefined'&&CampusCS.active())return false;
  if(typeof viewer!=='undefined'&&viewer)return false;
  if(typeof director!=='undefined'&&director)return false;
  if(typeof mutedUI!=='undefined'&&mutedUI)return false;
  if(typeof SchoolGuard!=='undefined'&&SchoolGuard.banned(player))return false;
  return true;
 }
 function active(){return !!state&&state.stage!=='closed'}
 function ensureUI(){
  if(uiReady||typeof document==='undefined')return;
  uiReady=true;
  hud=document.createElement('div');hud.id='policeHud';hud.hidden=true;document.body.appendChild(hud);
  btn=document.createElement('button');btn.id='policeSurrender';btn.type='button';btn.hidden=true;btn.textContent='长按投降';document.body.appendChild(btn);
  fade=document.createElement('div');fade.id='policeFade';fade.hidden=true;document.body.appendChild(fade);
  btn.addEventListener('pointerdown',e=>{e.preventDefault();held=true;try{btn.setPointerCapture(e.pointerId)}catch{}});
  for(const ev of ['pointerup','pointercancel','lostpointercapture'])btn.addEventListener(ev,()=>{held=false});
  window.addEventListener('keydown',e=>{if(e.code==='KeyK'&&!e.repeat&&!typ(e)&&canRun()&&!gate&&!paused)keyHeld=true});
  window.addEventListener('keyup',e=>{if(e.code==='KeyK')keyHeld=false});
  window.addEventListener('blur',()=>{keyHeld=held=false});
  document.addEventListener('visibilitychange',()=>{if(document.hidden)keyHeld=held=false});
 }
 function hideUI(){
  ensureUI();
  if(hud&&!hud.hidden)hud.hidden=true;
  if(btn&&!btn.hidden)btn.hidden=true;
  lastHud='';
 }
 function alertMsg(text){
  if(typeof guard!=='undefined'&&guard){guard.alarm=text;guard.alarmDetail='按 K 或长按按钮投降';guard.alarmTime=3.0}
  if(typeof toast==='function')toast(text,2.6);
  if(typeof Online!=='undefined'&&Online.saveSoon)Online.saveSoon()
 }
 function stop(o){
  if(!o)return;
  o.policeAI=null;o.seated=true;o.pooled=true;
  const i=crowd.indexOf(o);if(i>=0)crowd.splice(i,1)
 }
 function clearForces(silent=false){
  if(state){
   for(const c of state.cars){
    if(!c||c===vehicle)continue;
    const i=cars.indexOf(c);if(i>=0)cars.splice(i,1);
    if(typeof nearCar!=='undefined'&&nearCar===c)nearCar=null
   }
   state.cars.length=0;
   for(const o of state.officers)stop(o);
   state.officers.length=0
  }
  if(!silent)hideUI()
 }
 function reset(silent=false){
  clearTimeout(closeTimer);clearTimeout(arrestTimer);arrestTimer=0;
  if(state){clearForces(silent);state=null}
  pendingRestore=null;
  if(!silent)hideUI()
 }
 function snapshot(){
  if(!state||state.stage==='closed')return null;
  return {tier:state.tier,stage:state.stage}
 }
 function restore(raw){
  pendingRestore=null;
  if(!raw||typeof raw!=='object')return;
  const tier=clamp(Number(raw.tier)|0,0,2);
  pendingRestore={tier}
 }
 function makeState(tier,cause){
  const c=vehicle||player;
  return {owner:guard,stage:'dispatch',tier:clamp(tier,0,2),cause,clock:0,lost:0,lastSeen:{x:c.x,z:c.z},
   engaged:false,cars:[],officers:[],spawnT:0,lastSpawn:-99,fireOpen:false,fireWarn:1,arrest:0,arrestFor:null,
   surr:0,peaceful:false,lastAttack:0,orderSaid:false,stageClock:0,ramAt:-99,result:null,searchNoted:false}
 }
 function setStage(s){
  if(!state||state.stage===s||state.stage==='closed')return;
  state.stage=s;state.stageClock=0;state.arrest=0;state.arrestFor=null;
  if(s==='firefight'){state.fireOpen=false;state.fireWarn=1;state.peaceful=false}
  if(s==='search'&&!state.searchNoted){state.searchNoted=true;if(typeof toast==='function')toast('失去目标 · 警方搜索中',2.2)}
 }
 function escalate(tier){
  if(!state||state.stage==='closed')return;
  if(tier>state.tier){
   state.tier=clamp(tier,0,2);
   if(tier>=2){setStage('firefight');alertMsg('警方交火 · 增援赶来')}
   else if(tier===1){
    if(state.stage==='stop'||state.stage==='search')setStage('pursuit');
    alertMsg('拒绝拦停 · 警方追捕')
   }
  }else if(tier>=2&&state.stage!=='firefight'&&state.stage!=='closed'){
   setStage('firefight');alertMsg('警方交火 · 增援赶来')
  }
 }
 function report(target,kind='melee',pos=null){
  if(!canRun()||!target||target.policeAI)return false;
  if(target.type!=='citizen'&&crowd.indexOf(target)<0)return false;
  if(typeof SchoolGuard!=='undefined'&&SchoolGuard.target(target))return false;
  if(typeof RaceProtection!=='undefined'&&RaceProtection.inside(target))return false;
  if(state&&state.stage==='closed')return false;
  const nowT=sim,prev=recentHits.get(target);
  if(prev&&prev.owner===guard&&abs(prev.t-nowT)<.18){
   if(rank(kind)>rank(prev.kind)){prev.kind=kind;startOrUpdate(kind,pos||{x:target.x,z:target.z})}
   return true
  }
  recentHits.set(target,{t:nowT,kind,owner:guard});
  startOrUpdate(kind,pos||{x:target.x,z:target.z});
  return true;
 }
 function rank(kind){return kind==='gun'||kind==='explosion'||kind==='special'?2:kind==='vehicle'?1:0}
 function startOrUpdate(kind,pos){
  if(state&&state.owner!==guard)reset(true);
  const armed=rank(kind)>=2,c=vehicle||player;
  if(!state){
   state=makeState(armed?2:0,kind);Online.Jingzhou?.event('wanted');
   if(armed)setStage('firefight');
   alertMsg('袭击路人 · 警车赶来');
   if(typeof Online!=='undefined'&&Online.saveSoon)Online.saveSoon();
   return
  }
  state.lastSeen.x=c.x;state.lastSeen.z=c.z;state.lost=0;state.searchNoted=false;
  if(state.stage==='search'){setStage(state.tier>=2?'firefight':state.tier>=1?'pursuit':'stop');state.lost=0}
  if(armed)escalate(2);
  else if(kind==='vehicle'||kind==='melee')escalate(1);
  if(kind==='melee'||kind==='vehicle')state.lastAttack=state.clock
 }
 function isNeutralActor(actor){
  return !!actor&&(actor.type==='citizen'||crowd.indexOf(actor)>=0)
 }
 // Called from the shooting code when a cast ray hits a person.
 function gunHit(alarm,shooter){
  if(!canRun()||!alarm||(shooter!==vehicle&&shooter!==player))return;
  const actor=alarm.actor;if(alarm.kind!=='person'||!isNeutralActor(actor))return;
  if(actor.policeAI){officerHit(actor,'gun');return}
  report(actor,'gun',{x:alarm.x,z:alarm.z});
  if(state)state.lastAttack=state.clock
 }
 // A bullet hitting cover right beside an officer counts as opening fire on police.
 function gunWall(p,shooter){
  if(!state||!active()||!canRun()||(shooter!==vehicle&&shooter!==player))return;
  if(!p)return;
  for(const o of state.officers){
   if(!o.policeAI||o.policeAI.down||o.down>0)continue;
   if(hypot(o.x-p.x,o.z-p.z,o.y+.9-p.y)<2.8&&abs(o.y-p.y)<2.6){
    state.lastAttack=state.clock;escalate(2);alertMsg('袭警 · 警方开火');return
   }
  }
 }
 function officerHit(o,kind='gun'){
  if(!canRun()||!o)return;
  if(state&&state.stage==='closed')return;
  if(!state)state=makeState(2,kind);
  state.lastSeen.x=(vehicle||player).x;state.lastSeen.z=(vehicle||player).z;state.lost=0;
  escalate(2);
  state.lastAttack=state.clock;
  if(kind!=='gun'&&o.policeAI&&!o.policeAI.down&&o.down<=0&&typeof StreetDamage!=='undefined'){
   try{StreetDamage.knockLocal(o,{x:(o.x-(player.x-o.x))||1,z:(o.z-(player.z-o.z))||1},true)}catch{}
  }
  if(o.policeAI)o.policeAI.down=true;
  if(kind!=='gun')alertMsg('袭警 · 警方开火')
 }
 // Downed by police fire: arrest handles respawn, never the hospital/defeat screen.
 function playerDown(){
  if(!state||!active())return false;
  arrest('downed');return true
 }
 function nearestOfficer(who){
  let best=null,d=Infinity;
  for(const o of state.officers){
   const p=o.policeAI;if(!p||p.down||o.down>0)continue;
   const q=hypot(o.x-who.x,o.z-who.z);
   if(q<d){d=q;best=o}
  }
  return best?{officer:best,d}:null
 }
 function clearBetween(a,who,tol){
  const p=V(a.x,a.y+1.42,a.z),b=V(who.x,who.y+(vehicle?1.1:1.42),who.z);
  const d=p.distanceTo(b);if(d<.25)return true;
  const dir=b.clone().sub(p).multiplyScalar(1/d);
  const hit=scanRay(p,dir,d,false);
  return !hit.o||hit.d>=d-tol
 }
 function canSee(a,who){
  const p=V(a.x,a.y+1.42,a.z),b=V(who.x,who.y+(vehicle?1.15:1.45),who.z);
  const d=p.distanceTo(b);if(d>78)return false;
  const dir=b.clone().sub(p).multiplyScalar(1/d);
  const hit=scanRay(p,dir,d,false);
  return !hit.o||hit.d>=d-.35
 }
 function spotAt(cx,cz,a,r){
  const x=cx+sin(a)*r,z=cz+cos(a)*r;
  if(typeof overWater==='function'&&overWater(x,z))return null;
  const y=groundAt(x,z);
  if(!(y>-2))return null;
  if(obAt(x,y+.95,z,1.15,1.35,.5))return null;
  for(const [ox,oz] of [[2.3,0],[-2.3,0],[0,2.8],[0,-2.8]]){
   if(obAt(x+ox,y+.95,z+oz,1,1.35,.5))return null;
   if(abs(groundAt(x+ox,z+oz)-y)>.42)return null
  }
  return {x,z,y}
 }
 function findSpot(c0){
  const base=player.a;
  for(const r of [34,42,50,28,58])for(let k=0;k<14;k++){
   const a=base+PI*.55+(k%2?1:-1)*(floor(k/2)+1)*.34;
   const s=spotAt(c0.x,c0.z,a,r);if(s)return s
  }
  for(const r of [24,18])for(let k=0;k<12;k++){
   const s=spotAt(c0.x,c0.z,k/12*TAU,r);if(s)return s
  }
  return null
 }
 function spawnUnit(){
  const p=vehicle||player,spot=findSpot(p);
  if(!spot)return false;
  const a=atan2(p.x-spot.x,-(p.z-spot.z));
  const c=addCar(spot.x,spot.z,a,0xf2f5f2,12,false,false);
  c.police=true;c.siren=true;c.bot=false;c.sp=0;c.vx=c.vz=c.vy=0;
  c.pilot={steer:0,gas:0};
  c.policeAI={mode:'drive',stuck:0,lastD:Infinity,t:0,deployed:false};
  state.cars.push(c);state.lastSpawn=state.clock;
  return true;
 }
 function setupOfficer(o,c){
  o.name='警官';o.police=true;o.uniform=true;o.jobStyle=1;o.palette=0x22407c;o.pants=0x16233a;
  o.skin=0xe3b088;o.hair=0x1b1d24;o.variant=1;o.path=null;o.seated=false;
  o.angry=o.panic=o.wave=o.look=o.wait=o.follow=0;o.down=0;o.streetDown=null;o.vital=64;
  o.policeAI={cd:rnd()*.45,shots:0,reload:0,down:false,unit:c};
  state.officers.push(o);state.engaged=true
 }
 function spawnOfficers(c,n){
  const si=sin(c.a),co=cos(c.a);
  for(let i=0;i<n;i++){
   const side=i%2?1:-1,fw=i<2?.55:-1.15;
   let x=c.x+co*1.5*side+si*fw,z=c.z+si*1.5*side-co*fw;
   if(obAt(x,c.y+.4,z,.3,1.5,.4)){x=c.x+co*1.5*side;z=c.z+si*1.5*side}
   if(obAt(x,c.y+.4,z,.3,1.5,.4)){x=c.x+si*.9*(i?1:-1);z=c.z-co*.9*(i?1:-1)}
   const o=civilian(x,z);
   setupOfficer(o,c)
  }
 }
 function deployUnit(c){
  const u=c.policeAI;if(!u||u.deployed)return;
  u.deployed=true;u.mode='parked';
  if(c.pilot){c.pilot.gas=0;c.pilot.steer=0}
  if(c===vehicle)return;
  spawnOfficers(c,2);
  if(state&&!state.orderSaid&&state.tier===0&&state.stage!=='firefight'){
   const o=state.officers[state.officers.length-1];
   if(o&&typeof say==='function'){state.orderSaid=true;say(o,'站住，放下武器！',2.8)}
  }
 }
 function driveTo(c,tx,tz,dt){
  const u=c.policeAI,dx=tx-c.x,dz=tz-c.z,d=hypot(dx,dz);
  u.t+=dt;
  if(abs(d-u.lastD)<.05&&abs(c.sp)<.7)u.stuck+=dt;else u.stuck=max(0,u.stuck-dt*.6);
  u.lastD=d;
  const want=atan2(dx,-dz),err=ang(c.a,want);
  let steer=clamp(err*2,-1,1),gas=1;
  if(abs(err)>1.25)gas=.4;
  if(abs(err)>1.85)gas=-.35;
  if(d<11)gas=d<6?-.8:.08;
  if(abs(c.sp)>13&&d<20)gas=-.7;
  if(u.stuck>1.1){gas=-1;steer=-steer;if(u.stuck>3.4){u.stuck=.6}}
  c.pilot.steer=steer;c.pilot.gas=clamp(gas,-1,1)
 }
 function moveTo(n,tx,tz,speed,dt){
  const dx=tx-n.x,dz=tz-n.z,d=hypot(dx,dz);
  if(d<.3){n.speed=damp(n.speed,0,10,dt);return}
  const want=atan2(dx,dz);
  n.a+=ang(n.a,want)*min(1,8*dt);
  n.speed=damp(n.speed,speed,9,dt);
  const step=n.speed*dt;
  if(step>1e-4){
   const nx=n.x+sin(n.a)*step,nz=n.z+cos(n.a)*step;
   if(!obAt(nx,n.y+.2,nz,.28,1.5,.45)){n.x=nx;n.z=nz}
   else{n.a=want+(n.id%2?1:-1)*.9;n.speed*=.55}
  }
  const gy=floorAt(n.x,n.y+.5,n.z,.23);
  if(Number.isFinite(gy)&&abs(gy-n.y)<1.25)n.y=gy;
 }
 function tickOfficers(dt){
  const who=vehicle||player;
  let sees=false;
  for(const n of state.officers){
   const p=n.policeAI;if(!p)continue;
   n.down=max(0,n.down-dt);n.tilt=damp(n.tilt,clamp(n.down*4.13),12,dt);
   if(p.down||n.down>0||n.streetDown||n.rescuedDown>0){p.down=true;n.speed=damp(n.speed,0,12,dt);continue}
   if(p.reload>0){p.reload-=dt;n.speed=damp(n.speed,0,10,dt);n.a+=ang(n.a,atan2(who.x-n.x,who.z-n.z))*min(1,8*dt);continue}
   const dx=who.x-n.x,dz=who.z-n.z,d=hypot(dx,dz);
   const eye=canSee(n,who);if(eye)sees=true;
   if(state.stage==='search'){
    const lx=state.lastSeen.x,lz=state.lastSeen.z;
    if(hypot(lx-n.x,lz-n.z)>1.6)moveTo(n,lx,lz,2.7,dt);
    else{n.speed=damp(n.speed,0,10,dt);n.a+=1.1*dt}
    continue
   }
   if(state.peaceful&&state.tier>=2||state.stage==='stop'||state.stage==='pursuit'){
    const keep=state.stage==='stop'?1.55:1.6;
    const spd=state.stage==='pursuit'||state.peaceful?3.7:2.5;
    if(d>keep)moveTo(n,who.x,who.z,spd,dt);
    else{n.speed=damp(n.speed,0,10,dt);n.a+=ang(n.a,atan2(dx,dz))*min(1,8*dt)}
    continue
   }
   if(state.stage==='firefight'||state.tier>=2){
    if(state.peaceful){if(d>2.2)moveTo(n,who.x,who.z,3.4,dt);else{n.speed=damp(n.speed,0,10,dt);n.a+=ang(n.a,atan2(dx,dz))*min(1,8*dt)};continue}
    if(d>14)moveTo(n,who.x,who.z,3.2,dt);
    else if(d<6&&eye)moveTo(n,n.x-(dx/max(d,.1))*2.6,n.z-(dz/max(d,.1))*2.6,2.2,dt);
    else{n.speed=damp(n.speed,0,10,dt);n.a+=ang(n.a,atan2(dx,dz))*min(1,8*dt)}
    p.cd-=dt;
    if(state.fireOpen&&eye&&p.cd<=0&&state.shooters<2){
     state.shooters++;
     fireAt(n,who);
     p.cd=.42+rnd()*.45;p.shots++;
     if(p.shots>=5){p.shots=0;p.reload=1.15}
    }
    continue
   }
   // dispatch waiting / idle
   if(d>3)n.a+=ang(n.a,atan2(dx,dz))*min(1,6*dt)
  }
  return sees
 }
 function fireAt(n,who){
  const from=V(n.x,n.y+1.42,n.z),to=V(who.x,who.y+(vehicle?1.05:1.3),who.z);
  const dir=to.clone().sub(from),d=dir.length();if(d<.1)return;
  dir.multiplyScalar(1/d);
  const hit=scanRay(from,dir,d,false);
  if(hit.o&&hit.d<d-.4)return;
  if(typeof trace==='function')trace(from,to,0xffe08a,.09,.035);
  if(typeof tone==='function')tone(920,170,.07,.045,'square');
  const acc=clamp(1-d/70,.4,1);
  if(rnd()<acc&&typeof hurtHero==='function')hurtHero(6+(state.tier>=2?1:0),n.x,n.z,'police')
 }
 function arrest(reason){
  if(active())Online.Jingzhou?.event('arrest');
  if(!state||state.stage==='closed')return;
  state.stage='closed';state.result='arrested';
  clearForces(true);hideUI();
  ensureUI();
  if(typeof Online!=='undefined'&&Online.saveSoon)Online.saveSoon();
  clearTimeout(arrestTimer);
  if(fade){fade.hidden=false;fade.classList.remove('on');void fade.offsetWidth;fade.classList.add('on')}
  const g=guard,owner=state;
  arrestTimer=setTimeout(()=>{
   if(typeof vehicle!=='undefined'&&vehicle){
    try{board()}catch{}
    if(vehicle){vehicle=null;try{restorePerspective(null)}catch{}}
   }
   player.x=courtStart.x;player.z=courtStart.z;
   const y=floorAt(player.x,2,player.z,.29);
   player.y=Number.isFinite(y)?y:.08;player.a=courtStart.a||0;
   player.vx=player.vz=player.vy=0;player.down=0;player.speed=0;player.speedCapped=false;
   if(typeof guard!=='undefined'&&guard){if(reason==='downed')guard.hp=max(1,round(guard.maxHP*.5));guard.safe=2.4}
   if(typeof syncUI==='function')syncUI();
   if(fade)setTimeout(()=>{fade.classList.remove('on');fade.hidden=true},420);
   if(typeof toast==='function')toast(reason==='downed'?'被警方击倒并逮捕 · 已在警局门口恢复':'已被警方逮捕 · 已带回警局门口',2.8);
   clearTimeout(closeTimer);
   closeTimer=setTimeout(()=>{if(state===owner)state=null},700)
  },340)
 }
 function closeCase(reason){
  if(!state||state.stage==='closed')return;
  state.stage='closed';state.result=reason;
  const owner=state;
  clearForces(true);hideUI();
  if(typeof toast==='function')toast(reason==='escaped'?'已脱身 · 警方解除追捕':'警方已撤离',2.4);
  if(typeof sfx==='function')sfx('chime',.45);
  if(typeof Online!=='undefined'&&Online.saveSoon)Online.saveSoon();
  clearTimeout(closeTimer);
  closeTimer=setTimeout(()=>{if(state===owner)state=null},450)
 }
 function tick(dt){
  ensureUI();
  if(!canRun()){if(state||pendingRestore)reset();hideUI();return}
  if(state&&state.owner!==guard)reset(true);
  if(!state&&pendingRestore&&guard){
   const t=pendingRestore.tier;pendingRestore=null;
   state=makeState(t,t===2?'gun':t===1?'vehicle':'melee');
   if(t===2)setStage('firefight');else if(t===1)setStage('pursuit');
   alertMsg('警方追捕仍在继续')
  }
  if(!state){hideUI();return}
  if(state.stage==='closed'){hideUI();return}
  if(guard.ended){reset();return}
  const c=vehicle||player;
  state.clock+=dt;state.stageClock+=dt;
  if(guard.hp<=0){arrest('downed');return}
  // Surrender: hold K or the on-screen button for one second. A moving car is braked first.
  const wantHeld=held||keyHeld;
  if(wantHeld){
   const near=nearestOfficer(c);
   const dist=near?hypot(near.o.x-c.x,near.o.z-c.z):Infinity;
   if(dist<46&&(state.engaged||state.cars.length)){
    if(vehicle){vehicle.sp=damp(vehicle.sp,0,7,dt);vehicle.vx=damp(vehicle.vx,0,6,dt);vehicle.vz=damp(vehicle.vz,0,6,dt)}
    state.surr+=dt;
    if(state.surr>=1&&(!vehicle||abs(vehicle.sp)<1.3)){arrest('surrender');return}
   }else state.surr=0
  }else state.surr=0;
  // Unarmed for three seconds: police hold fire and move in to arrest.
  if(state.tier>=2&&state.stage!=='closed'){
   const unarmed=!vehicle&&typeof tool!=='undefined'&&tool===3;
   if(unarmed&&state.clock-state.lastAttack>3){
    if(!state.peaceful){state.peaceful=true;if(state.stage==='firefight'){state.fireOpen=false}}
   }else if(state.peaceful){state.peaceful=false;if(state.stage==='firefight'){state.fireWarn=1.1;state.fireOpen=false}}
  }
  // Ramming a parked police car while it blocks the road.
  if(vehicle&&!vehicle.dead&&state.clock-state.ramAt>1.6){
   const vx=vehicle.vx+sin(vehicle.a)*vehicle.sp,vz=vehicle.vz-cos(vehicle.a)*vehicle.sp,speed=hypot(vx,vz);
   for(const pc of state.cars){
    if(pc===vehicle||pc.dead)continue;
    if(abs(pc.x-vehicle.x)<3.1&&abs(pc.z-vehicle.z)<3.3&&speed>5.5){
     state.ramAt=state.clock;escalate(1);break
    }
   }
  }
  // Keep spawning up to the cap for the current tier.
  const cap=TIER_CARS[state.tier];
  if(state.cars.length<cap&&state.clock-state.lastSpawn>(state.cars.length?1.8:.05)){
   spawnUnit()
  }
  // Vehicle units.
  for(const pc of state.cars){
   const u=pc.policeAI;if(!u)continue;
   if(pc===vehicle){if(!u.deployed)deployUnit(pc);u.mode='stolen';continue}
   if(u.deployed){if(pc.pilot){pc.pilot.gas=0;pc.pilot.steer=0};continue}
   if(pc.dead||pc.hull<=0){deployUnit(pc);continue}
   if(!active())continue;
   const target=state.stage==='search'?state.lastSeen:c;
   driveTo(pc,target.x,target.z,dt);
   const d=hypot(target.x-pc.x,target.z-pc.z);
   const arrive=state.stage==='search'?8:12;
   if((d<arrive&&(abs(pc.sp)<4.5&&u.t>1.1||u.t>17))||u.t>24)deployUnit(pc)
  }
  // First officers on scene take over from the dispatch stage.
  if(state.stage==='dispatch'&&state.engaged)setStage(state.tier>=2?'firefight':state.tier>=1?'pursuit':'stop');
  // Officers, sight and evidence timers.
  state.shooters=0;
  const sees=tickOfficers(dt);
  if(state.engaged){
   if(sees){state.lost=0;state.lastSeen.x=c.x;state.lastSeen.z=c.z;state.searchNoted=false}
   else state.lost+=dt;
   if(state.stage!=='search'&&state.lost>=3)setStage('search');
   else if(state.stage==='search'&&sees)setStage(state.tier>=2?'firefight':state.tier>=1?'pursuit':'stop');
   if(state.lost>=LOST_CLOSE[state.tier]){closeCase('escaped');return}
  }
  // Stop -> pursuit when the player clearly drives or runs away.
  if(state.stage==='stop'&&state.stageClock>1.3){
   const near=nearestOfficer(c);
   const far=!!near&&near.d>16;
   const fleeing=vehicle?abs(vehicle.sp)>4.2:(player.speed>2.4&&(!near||near.d>5));
   if(far||fleeing){state.tier=max(state.tier,1);setStage('pursuit');alertMsg('拒绝拦停 · 警方追捕')}
  }
  // First return fire always gets a one second warning.
  if(state.stage==='firefight'&&!state.peaceful&&!state.fireOpen&&state.engaged){
   state.fireWarn-=dt;
   if(state.fireWarn<=0){
    state.fireOpen=true;
    if(typeof guard!=='undefined'&&guard){guard.alarm='警察开火 · 还击或投降';guard.alarmDetail='按 K 或长按按钮投降';guard.alarmTime=2.6}
    if(typeof toast==='function')toast('警察开火 · 还击或投降',2.4)
   }
  }
  // Arrest control: officer in range, clear line, player not fleeing.
  if(true){
   const inCar=!!vehicle;
   const need=inCar?2:1.5;
   let best=null;
   for(const o of state.officers){
    const p=o.policeAI;if(!p||p.down||o.down>0)continue;
    const dx=o.x-c.x,dz=o.z-c.z,d=hypot(dx,dz);
    if(d>(inCar?3.1:2.05))continue;
    if(abs(o.y-c.y)>(inCar?2.2:1.6))continue;
    if(inCar&&(abs(vehicle.sp)>1.3||abs(vehicle.vx)+abs(vehicle.vz)>2.2))continue;
    if(!inCar&&player.speed>2.6)continue;
    if(!clearBetween(o,c,inCar?2.6:.32))continue;
    best=o;break
   }
   if(best){
    if(state.arrestFor&&state.arrestFor!==best)state.arrest=0;
    state.arrestFor=best;state.arrest+=dt;
    if(state.arrest>=need){arrest('caught');return}
   }else{state.arrest=0;state.arrestFor=null}
  }else{state.arrest=0;state.arrestFor=null}
  renderUI(sees)
 }
 function directionText(who,dx,dz){
  if(!dx&&!dz)return '';
  const fwd=vehicle?sin(player.a):sin(player.a),fz=vehicle?-cos(player.a):cos(player.a);
  const rx=vehicle?cos(player.a):-cos(player.a),rz=vehicle?sin(player.a):sin(player.a);
  const f=dx*fwd+dz*fz,s=dx*rx+dz*rz;
  if(abs(f)>=abs(s))return f>=0?'前方':'后方';
  return s>=0?'右侧':'左侧'
 }
 function renderUI(sees){
  if(!state||state.stage==='closed'){hideUI();return}
  ensureUI();
  const who=vehicle||player;
  let near=null,nd=Infinity;
  for(const c of state.cars){
   if(c.dead||c===vehicle)continue;
   const d=hypot(c.x-who.x,c.z-who.z);if(d<nd){nd=d;near=c}
  }
  for(const o of state.officers){
   if(!o.policeAI||o.policeAI.down||o.down>0)continue;
   const d=hypot(o.x-who.x,o.z-who.z);if(d<nd){nd=d;near=o}
  }
  let line=STAGE_LABEL[state.stage]||'警方行动';
  if(state.stage==='search')line+=' · 保持隐蔽';
  else if(state.stage==='firefight')line+=state.peaceful?' · 警方停火':' · 还击或投降';
  else if(state.stage==='stop')line+=' · 站住，放下武器';
  else if(state.stage==='pursuit')line+=' · 投降或甩开';
  if(near){
   const dir=directionText(who,near.x-who.x,near.z-who.z);
   line+='　'+round(nd)+'m '+dir
  }
  let bar='';
  if(state.surr>0){bar='<i style="width:'+clamp(state.surr*100,0,100).toFixed(0)+'%"><em>投降中</em></i>'}
  else if(state.arrest>0){
   const need=vehicle?2:1.5;
   bar='<i style="width:'+clamp(state.arrest/need*100,0,100).toFixed(0)+'%"><em>正在逮捕 '+floor(clamp(state.arrest/need,0,1)*100)+'%</em></i>'
  }
  const html='<b>'+line+'</b>'+(bar?'<span class="pbar">'+bar+'</span>':'');
  if(html!==lastHud){lastHud=html;hud.innerHTML=html}
  if(hud.hidden)hud.hidden=false;
  const label=(vehicle?'停车后长按投降':'长按投降')+(typeof touchUI!=='undefined'&&touchUI?'':' · K');
  if(btn.textContent!==label)btn.textContent=label;
  if(btn.hidden)btn.hidden=false;
  btn.classList.toggle('on',state.surr>0)
 }
 // Test hooks (used by regression scripts; no game logic depends on them).
 function debug(){return state?{stage:state.stage,tier:state.tier,cars:state.cars.length,officers:state.officers.length,engaged:state.engaged,arrest:state.arrest,lost:state.lost,result:state.result}:null}
 function force(kind){if(kind)startOrUpdate(kind,{x:player.x,z:player.z});}
 return {tick,report,gunHit,gunWall,officerHit,playerDown,reset,snapshot,restore,active,debug,force}
})();
