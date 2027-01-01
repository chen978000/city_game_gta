// ─── 丧尸版 (Zombie mode) ───────────────────────────────────────────────────
// An extra mode layered on top of the existing guard / monsters / weapons
// pipeline. Every hook in the base game is guarded by guard.zombie, which is
// only set here, so the original run, challenges and online modes stay intact.
// Flow: 4 chapters (3 hordes + Tyrant boss), PP & combo, part drops, four
// craftable combo weapons, a safe-house upgrade/crafting bench between waves,
// air-drop supplies, death retry and victory.

const Z_BASE={hp:100,ward:10};
const Z_PARTS=[
 {key:'battery',name:'电池',color:0xffd84a},
 {key:'powder',name:'火药',color:0xff8a4a},
 {key:'laser',name:'激光管',color:0x6fe6ff},
 {key:'blade',name:'刀刃',color:0xd7e3ee}
];
const Z_MODS=[
 {key:'arc',name:'电弧霰弹枪',desc:'命中时电弧跳跃至附近 2 个丧尸',need:[2,0,0,1]},
 {key:'blast',name:'爆裂机枪',desc:'每第 3 发命中引发范围爆炸',need:[1,2,0,0]},
 {key:'laser',name:'激光手枪',desc:'全武器伤害永久 +30%',need:[0,1,2,0]},
 {key:'pierce',name:'穿甲鱼叉',desc:'命中时贯穿直线上的额外 2 个丧尸',need:[0,0,1,2]}
];
const Z_UPS=[
 {key:'body',name:'体魄',desc:'生命上限 +30，并回复 30 生命',cost:90},
 {key:'rage',name:'狂暴',desc:'全武器伤害 +12%',cost:110},
 {key:'wall',name:'铁壁',desc:'护盾上限 +8，并充满护盾',cost:80},
 {key:'supply',name:'战术补给',desc:'补给箱来得更快，换弹更利索',cost:70}
];
const Z_WAVES=[
 {name:'街区沦陷',goal:16,cap:9,rate:1.18,pool:[['walker',1]],hps:.95},
 {name:'狂奔尸群',goal:24,cap:12,rate:.94,pool:[['walker',.56],['runner',.44]],hps:1.22},
 {name:'酸雨吐息',goal:30,cap:14,rate:.8,pool:[['walker',.42],['runner',.3],['spitter',.28]],hps:1.55},
 {name:'暴君降临',goal:0,cap:6,rate:2.8,pool:[['walker',.4],['runner',.35],['spitter',.25]],hps:1.9,boss:1}
];
// [名字, 生命, 速度, 高度, 半径, 近战距离, 伤害, PP, 主色, 甲色, 发光色]
const ZOMBIE_FAUNA={
 walker:['游荡者',42,2.05,1.72,.5,1.72,9,6,0x4d5a48,0x2e3a2c,0xc8ff7a],
 runner:['奔袭者',30,4.25,1.64,.44,1.72,7,8,0x5e3d3a,0x35262a,0xff7a4a],
 spitter:['喷吐者',64,1.95,1.8,.56,1.72,12,12,0x3c5361,0x233847,0x7dffd8],
 brute:['暴徒',280,2.45,2.5,.86,2.35,20,28,0x4d3c30,0x2c2521,0xffb347],
 tyrant:['暴君',3000,2.75,4.6,1.72,4.2,30,220,0x2c202b,0x5a1f2e,0xff4d5e]
};
Object.assign(fauna,ZOMBIE_FAUNA);
Object.assign(items,{zpart:['丧尸零件',0x9dff6b,'⚙'],zsup:['补给箱',0xffd166,'▣']});
let zrun=null;

const zhex=c=>'#'+c.toString(16).padStart(6,'0');
function zmsg(z,text,time=2.2){if(!z)return;z.msg=text;z.msgT=time}

/* ── zombie models ─────────────────────────────────────────────────────── */
function zombieBeast(n){
 const k=n.kind,def=fauna[k]||ZOMBIE_FAUNA.walker,s=n.size||1;
 const anim=n.walk,spawn=clamp(1-(n.spawn||0)*1.5,.06,1),h=def[3]*s*spawn;
 const base=def[8],plate=def[9],light=n.hurt>.06?0xfff3c4:def[10],eye=n.hurt>.06?0xffffff:0xfff2a0,dark=0x1b1c22;
 const warning=n.wind>0?n.wind/max(.01,n.windTotal):0;
 const B=trs(beastBase,n.x,n.y,n.z,h,h,h,n.a,warning*.2-(n.hurt||0)*.34,0);
 const tile=(x,y,z,w,a,d,c,r=0,p=0,t=0,mesh=dyn,em=0)=>model(B,x,y,z,w,a,d,c,em?7:0,r,p,t,mesh);
 const glow=(x,y,z,w,a,d,c)=>tile(x,y,z,w,a,d,c,0,0,0,dyn,1);
 const bar=(x,y,z,a,b,c,width,depth,tint,fire=0)=>{
   const dx=a-x,dy=b-y,dz=c-z;
   tile((a+x)/2,(b+y)/2,(c+z)/2,width,hypot(dx,dy,dz)+width*.35,depth,tint,atan2(dx,dz),atan2(hypot(dx,dz),dy),0,dyn,fire)
 };
 const bulk=k==='brute'?1.4:k==='tyrant'?1.9:k==='runner'?.84:k==='spitter'?1.08:1;
 const bob=.012*sin(sim*3.1+n.id),sw=sin(anim),sw2=sin(anim+PI);
 const ty=.6+bob,sway=sin(anim*.5)*.03;
 // legs
 for(const side of [-1,1]){
   const t=side<0?sw:sw2,hx=side*.09*bulk,sx=hx*1.06;
   bar(hx,.455+bob,0,sx,.25+abs(t)*.03,t*.09,.112*bulk,.118*bulk,plate);
   bar(sx,.25+abs(t)*.03,t*.09,sx,.04,.03+max(0,t)*.09,.1*bulk,.1*bulk,base);
   tile(sx,.024,.055+max(0,t)*.09,.132*bulk,.048,.2+max(0,t)*.06,dark)
 }
 // pelvis + torso
 tile(0,.48+bob,0,.27*bulk,.15,.19*bulk,plate);
 tile(0,ty+.03,sway*.6,.3*bulk,.34,.215*bulk,base,0,.07+warning*.12,0);
 tile(0,ty+.1,.032,.215*bulk,.21,.2*bulk,plate,0,.05,0);
 if(k==='brute'||k==='tyrant')glow(0,ty+.09,.125*bulk,.1*bulk,.15,.05,light);
 else glow((n.id%2?.06:-.06)*bulk,ty+.01,.115*bulk,.052,.078,.03,light);
 // head + jaw + eyes
 const hd=ty+.3,hy=hd+bob*.4;
 tile(0,hy,.05+sway,.158*bulk,.165,.17,base,0,.09,0);
 tile(0,hy-.065,.08+sway,.118*bulk,.06,.12,plate,0,0,0);
 glow(-.042*bulk,hy+.02,.137+sway,.032,.026,.024,eye);
 glow(.042*bulk,hy+.02,.137+sway,.032,.026,.024,eye);
 // arms
 for(const side of [-1,1]){
   const shx=side*.19*bulk,shy=ty+.18,t=side<0?sw:sw2;
   if(k==='brute'||k==='tyrant'){
     const ex=side*.31*bulk,ez=.13+t*.07;
     bar(shx,shy,0,ex,.48,ez,.14*bulk,.14*bulk,base);
     bar(ex,.48,ez,ex+side*.025,.27-.03*t,.2+t*.14,.128*bulk,.13*bulk,plate);
     tile(ex+side*.025,.235,.245+t*.14,.14*bulk,.16,.128*bulk,base);
   }else{
     const ex=shx+side*.03,ez=.2+sway*2;
     bar(shx,shy,0,ex,shy+.02+t*.03,ez,.1*bulk,.1*bulk,base);
     bar(ex,shy+.02+t*.03,ez,ex-side*.02,shy+.06+t*.05,ez+.2,.094*bulk,.096*bulk,plate);
     tile(ex-side*.02,shy+.075+t*.05,ez+.24,.104*bulk,.07,.11,light,0,.2,0,dyn,1);
   }
 }
 // shoulder plates & accents
 for(const side of [-1,1])tile(side*.195*bulk,ty+.2,0,.13*bulk,.09,.155*bulk,plate,0,0,side*.2);
 if(k==='brute'){
   for(const side of [-1,1])tile(side*.21*bulk,ty+.31,0,.05,.13,.05,light,0,0,0,dyn,1);
   tile(0,ty+.19,-.06,.07,.2,.07,plate)
 }
 if(k==='tyrant'){
   const rage=n.hp<n.top*.4;
   for(let i=-1;i<=1;i++)tile(i*.075*bulk,ty+.34,-.06,.045,.18,.045,rage?0xff2f3d:light,0,-.2,0,dyn,1);
   for(const side of [-1,1]){
     bar(side*.13*bulk,ty+.25,.04,side*.23*bulk,ty+.52,.09,.055,.055,light,1);
     tile(side*.09*bulk,ty+.02,.13*bulk,.05,.12,.04,rage?0xff2f3d:light,0,0,0,dyn,1)
   }
 }
 if(warning>0&&(k==='brute'||k==='tyrant'))glow(0,ty+.1,.155*bulk,.13*bulk,.13,.05,0xff5a3a)
}

/* ── entry / lifecycle ─────────────────────────────────────────────────── */
function startZombieMode(){
 if(Online.active)return;
 bootSound();
 if(typeof endRace==='function'&&race)endRace(false);
 if(!guard)beginGame(false,0,true);
 const g=guard;if(!g)return;
 if(gate)closeSheet(true);
 hudPause=false;paused=false;
 document.body.classList.remove('inHome');
 zombieBegin(g)
}
function zombieBegin(g){
 if(g.rushMode&&reserve){if(gate)closeSheet(true);toggleRampage();g=guard}
 g.cityStats=Online.cityStats(g);
 if(vehicle)board();
 if(player.fly){player.fly=false;player.vy=0}
 for(const a of [monsters,hazards,podShots,cargo,rays,labels])a.length=0;
 zrun={pp:0,combo:0,comboT:0,best:0,wave:0,kills:0,waveKills:0,goal:0,cap:9,rate:1,pool:Z_WAVES[0].pool,hps:1,
   time:0,parts:[0,0,0,0],mods:{arc:0,blast:0,laser:0,pierce:0},up:{body:0,rage:0,wall:0,supply:0},
   alive:new Map(),phase:'prep',spawnT:1.6,spawned:0,shots:0,supplyT:11,msg:'',msgT:0,boss:null,bossPending:0,clearT:0,winT:0};
 g.zombie=true;g.phase='zombie';g.ended='';g.awaitStart=false;g.lockRetry=false;g.free=false;g.rushMode=false;g.touring=false;
 g.wave=4;g.loop=1;g.time=0;g.playTime=0;g.kills=0;g.waveKills=0;g.tag=0;g.hurt=0;g.bloom=0;g.buff=0;g.pulse=0;g.reload=0;g.flash=0;g.alarmTime=0;g.pickFor=0;
 g.setting={title:'丧尸版',harm:1.15,tough:1,pace:1,hp:0,ward:0};
 g.maxHP=Z_BASE.hp;g.hp=Z_BASE.hp;g.maxWard=Z_BASE.ward;g.ward=Z_BASE.ward;
 g.level=1;g.xp=0;g.power=1;g.crit=.075;g.mag=1;g.haste=0;g.drain=0;g.magnet=12;g.coolFactor=1;g.rate=1;g.holster=1;
 g.boss=null;g.bossPos=null;g.rest=0;
 startFists(g);Pack.refresh(g);lifting=0;cool=0;
 g.safe=1.6;g.clip=g.gear.cap;
 document.body.classList.add('zombie-on');
 zHudDom();
 zstartWave(1);
 syncUI();syncGuard();
 if(mouseMode&&!touchUI&&!armed&&typeof playMouse==='function')playMouse(true)
}
function zombieQuit(){
 const g=guard;
 if(typeof hideCursorPanel==='function')hideCursorPanel();
 usingHud=false;
 if(zrun){for(const n of monsters)n.dead=true}
 monsters.length=0;hazards.length=0;podShots.length=0;cargo.length=0;labels.length=0;
 zrun=null;
 if(g){g.zombie=false;g.ended='';g.phase='ready';g.boss=null;g.bossPos=null;g.alarmTime=0}
 document.body.classList.remove('zombie-on','zombie-touch');
 const el=$('zHud');if(el)el.remove();
 gate='';paused=false;
 showHome()
}
function zombieResume(){if(!guard?.zombie)return;hudPause=false;closeSheet(true);if(mouseMode&&!touchUI&&!padActive&&!document.pointerLockElement)playMouse(true)}

/* ── waves ─────────────────────────────────────────────────────────────── */
function zpickKind(){
 const z=zrun;let r=nextRoll(),sum=0;
 for(const [k,w] of z.pool){sum+=w;if(r<=sum)return k}
 return z.pool[0][0]
}
function zspawn(kind,x,z,scale){
 const g=guard,zg=zrun,def=fauna[kind]||ZOMBIE_FAUNA.walker;
 const n=spawnMob(kind,x,z,scale||1);
 n.zombie=1;n.lootIssued=true;n.captain=false;
 const hps=(zg.hps||1)*(kind==='tyrant'?1:rr(.88,1.12));
 n.top=n.hp=max(1,round(def[1]*hps));
 n.speed=def[2]*rr(.92,1.08)*(1+(zg.wave-1)*.035);
 n.timer=rr(.55,1.15);n.spawn=kind==='tyrant'?1.1:.62;
 zg.alive.set(n.id,n);
 return n
}
function zdrop(x,zz,k,val){
 const g=guard;
 const y=max(groundAt(x,zz)+.58,terrainDeck(x,zz)+.6);
 const p={k,zombieDrop:true,x,z:zz,y,val,age:0,id:++g.dropID,moving:false};
 cargo.push(p);return p
}
function zdropPart(n,count){
 const z=zrun,k=n.kind;
 for(let i=0;i<count;i++){
   const r=nextRoll();let idx=0;
   if(k==='runner')idx=r<.5?3:r<.7?0:r<.9?1:2;
   else if(k==='spitter')idx=r<.4?2:r<.7?0:1;
   else if(k==='brute')idx=floor(r*4)%4;
   else idx=r<.32?0:r<.62?1:r<.86?3:2;
   zdrop(n.x+rr(-.7,.7),n.z+rr(-.7,.7),'zpart',idx)
 }
}
function zsupply(){
 const c=vehicle||player,z=zrun;
 for(let i=0;i<26;i++){
   const a=rr(0,TAU),d=rr(9,16),x=c.x+sin(a)*d,zz=c.z+cos(a)*d;
   if(x<CDTerrain.left+4||x>CDTerrain.right-4||zz<CDTerrain.top+4||zz>CDTerrain.bottom-4)continue;
   if(obAt(x,terrainDeck(x,zz)+.4,zz,.6,2))continue;
   const r=nextRoll(),val=r<.42?'med':r<.72?'ammo':'part';
   zdrop(x,zz,'zsup',val);
   zmsg(z,'补给箱空投：'+(val==='med'?'医疗包':val==='ammo'?'弹药箱':'丧尸零件'),2.4);
   tone(520,780,.2,.08,'sine');return
 }
}
function zstartWave(n){
 const g=guard,z=zrun,cfg=Z_WAVES[n-1];if(!z||!cfg)return;
 z.wave=n;z.waveKills=0;z.phase='fight';z.clearT=0;z.winT=0;z.spawned=0;z.spawnT=n===4?2.4:1.7;z.supplyT=12;z.boss=null;z.bossPending=n===4?1.7:0;
 z.goal=cfg.goal;z.cap=cfg.cap;z.rate=cfg.rate;z.pool=cfg.pool;z.hps=cfg.hps;
 hazards.length=0;podShots.length=0;
 g.boss=null;g.bossPos=null;g.safe=max(g.safe,2.4);g.ended='';
 zmsg(z,cfg.boss?'终章 · 暴君降临':(n===1&&touchUI?'第 1 章 · '+cfg.name+'　左摇杆移动 · 拖动瞄准 · 右下开火':'第 '+n+' 章 · '+cfg.name),3.2);
 if(typeof musicCue==='function')musicCue('raid');
 tone(196,262,.3,.1,'triangle');tone(262,330,.24,.08,'triangle',.16)
}
function zopenHouse(){
 const z=zrun,g=guard;if(!z)return;
 z.phase='house';
 if(typeof musicCue==='function')musicCue('street');
 zrenderHouse()
}
function zwin(){
 const z=zrun,g=guard;if(!z||z.phase==='done')return;
 z.phase='done';
 for(const n of monsters)n.dead=true;monsters.length=0;hazards.length=0;podShots.length=0;
 openSheet('zresult','<div class="window finalBox zombieOver"><div class="eyebrow">VICTORY　/　尸潮平息</div><h2>天亮了</h2><p>暴君倒下，四章尸潮全部肃清。</p>'+
  '<div class="summary"><div><small>击杀</small><b>'+z.kills+'</b></div><div><small>最高连击</small><b>×'+z.best+'</b></div><div><small>用时</small><b>'+minute(z.time)+'</b></div></div>'+
  '<div class="subNote">剩余 PP '+z.pp+'　·　'+Z_MODS.filter(m=>z.mods[m.key]).map(m=>m.name).join(' / ')+(Z_MODS.some(m=>z.mods[m.key])?'':'暂无改装')+'</div>'+
  '<button type="button" class="launch" data-go="zagain">再战一轮 <small>ENTER</small></button><div class="otherModes"><button type="button" data-go="zquit">返回主菜单</button></div></div>')
}
function zdown(){
 const z=zrun;if(!z||z.phase==='dead')return;
 z.phase='dead';
 openSheet('zresult','<div class="window confirmBox zombieOver"><div class="eyebrow">DEBRIEF　/　阵亡</div><h2>你被尸群淹没了</h2><p>第 '+z.wave+' 章 · '+Z_WAVES[z.wave-1].name+'。重试会保留已经拿到的强化与改装。</p>'+
  '<div class="summary"><div><small>击杀</small><b>'+z.kills+'</b></div><div><small>最高连击</small><b>×'+z.best+'</b></div><div><small>剩余 PP</small><b>'+z.pp+'</b></div></div>'+
  '<button type="button" class="launch" data-go="zretry">重试本章 <small>ENTER</small></button><div class="otherModes"><button type="button" data-go="zquit">退出丧尸版</button></div></div>')
}
function zombieRetry(){
 const g=guard,z=zrun;if(!g||!z)return;
 g.ended='';g.hp=g.maxHP;g.ward=g.maxWard;g.safe=2.8;g.reload=0;g.clip=g.gear.cap;g.hurt=0;g.buff=0;g.pulse=0;
 for(const n of monsters)n.dead=true;monsters.length=0;z.alive.clear();hazards.length=0;podShots.length=0;
 closeSheet(true);
 zstartWave(z.wave)
}
function zombieAgain(){
 const g=guard,z0=zrun;if(!g||!z0)return;
 for(const n of monsters)n.dead=true;monsters.length=0;cargo.length=0;hazards.length=0;podShots.length=0;
 g.maxHP=Z_BASE.hp;g.hp=Z_BASE.hp;g.maxWard=Z_BASE.ward;g.ward=Z_BASE.ward;
 g.level=1;g.xp=0;g.power=1;g.crit=.075;g.mag=1;g.haste=0;g.drain=0;g.magnet=12;g.coolFactor=1;g.rate=1;g.holster=1;
 g.slot=0;g.safe=2.6;g.ended='';g.buff=0;g.pulse=0;g.reload=0;
 startFists(g);Pack.refresh(g);
 Object.assign(z0,{pp:0,combo:0,comboT:0,best:0,wave:0,kills:0,waveKills:0,time:0,parts:[0,0,0,0],mods:{arc:0,blast:0,laser:0,pierce:0},up:{body:0,rage:0,wall:0,supply:0},boss:null,bossPending:0,phase:'prep'});
 z0.alive.clear();
 closeSheet(true);
 zstartWave(1)
}

/* ── kills / rewards ───────────────────────────────────────────────────── */
function zkill(n){
 const g=guard,z=zrun,k=n.kind,def=fauna[k]||ZOMBIE_FAUNA.walker;
 z.combo=z.comboT>0?z.combo+1:1;z.comboT=4.2;z.best=max(z.best,z.combo);
 const mult=1+min(1.5,z.combo*.04);
 const gain=round((def[7]||6)*mult);
 z.pp+=gain;z.kills++;Online.storyEvent('kill');z.waveKills++;
 floatLabel(n,'+'+gain+' PP'+(z.combo>2?'  ×'+z.combo:''),'#ffe066',.95);
 if(k==='tyrant'){
   if(n.isBoss){
     z.boss=null;g.boss=null;
     for(const [id,o] of z.alive)if(o!==n){z.alive.delete(id);o.dead=true}
     if(z.phase==='fight'){z.phase='win';z.winT=2.1;zmsg(z,'暴君倒下了！',2.2);tone(392,784,.5,.12,'triangle');[0,1,2,3].forEach(i=>tone(523+i*110,523+i*110,.4,.08,'triangle',i*.09))}
   }
   return
 }
 const chance=k==='brute'?1:k==='spitter'?.42:k==='runner'?.34:.3;
 if(nextRoll()<chance)zdropPart(n,k==='brute'?2:1);
 if(nextRoll()<.075)dropAt(n,nextRoll()<.55?'med':'burst');
 if(z.phase==='fight'&&z.wave<4&&z.goal>0&&z.waveKills>=z.goal&&z.alive.size===0){
   z.phase='clear';z.clearT=1.5;zmsg(z,'尸潮清除 · 前往安全屋',2);tone(440,660,.3,.09,'triangle')
 }
}

/* ── combat extras ─────────────────────────────────────────────────────── */
function zombieAfterShot(){
 const g=guard,z=zrun;if(!z||!g||(z.phase!=='fight'&&z.phase!=='clear'))return;
 z.shots++;
 const t=g.lastTarget,hit=!!t&&!t.dead&&t.zombie&&g.tag>1.2;
 if(!hit)return;
 const hitDmg=g.gear.hit;
 if(z.mods.blast&&z.shots%3===0){
   blastAt(enemyCenter(t),hitDmg*.95,3.6,0xffa64a,'burst',t)
 }
 if(z.mods.arc){
   let from=enemyCenter(t),skip=[t];
   for(let j=0;j<2;j++){
     const b=closestEnemy(from,8.5,skip);if(!b||!b.zombie)break;
     const to=enemyCenter(b);sparkArc(from,to,0x7fe8ff);wound(b,hitDmg*.55,'arc',nextRoll()<g.crit,to);skip.push(b);from=to
   }
 }
 if(z.mods.pierce){
   const o=V(player.x,player.y+1.15,player.z),tp=enemyCenter(t),dir=tp.clone().sub(o),len=dir.length();
   if(len>.6){
     dir.multiplyScalar(1/len);let count=0;
     for(const n of monsters){
       if(n.dead||n===t||!n.zombie)continue;
       const v=enemyCenter(n).clone().sub(o),proj=v.dot(dir);
       if(proj<len*.9||proj>len+11)continue;
       const perp=v.addScaledVector(dir,-proj).length();
       if(perp>1.15+n.radius*.45)continue;
       wound(n,hitDmg*.6,'pierce',nextRoll()<g.crit,enemyCenter(n));
       if(++count>=2)break
     }
   }
 }
}
function zspit(n,t,c){
 if(n.spawn>0||n.dead)return;
 n.zspit=(n.zspit==null?rr(1.6,3.2):n.zspit)-t;
 if(n.zspit>0)return;
 const d=hypot(c.x-n.x,c.z-n.z);
 if(d<24&&d>3.6&&n.wind<=0){
   n.zspit=rr(3.1,4.5);
   warnAt(n,c.x,c.y,c.z,2.7,.95,fauna.spitter[6],'spore');
   tone(330,160,.2,.07,'triangle')
 }else n.zspit=.7
}
function zsummon(n,count){
 const z=zrun;if(!z)return;
 for(let i=0;i<count;i++){
   const a=rr(0,TAU),d=rr(3.5,6.5),x=n.x+sin(a)*d,zz=n.z+cos(a)*d;
   const k=nextRoll()<.5?'walker':nextRoll()<.72?'runner':'spitter';
   const m=spawnMob(k,x,zz,1);
   m.zombie=1;m.lootIssued=true;m.captain=false;
   const def=fauna[k];
   m.top=m.hp=max(1,round(def[1]*(z.hps||1)*.8));m.speed=def[2]*rr(.95,1.1);m.timer=rr(.4,.9);m.spawn=.5;
   z.alive.set(m.id,m)
 }
 ring(V(n.x,n.y+1.5,n.z),9,0xff4d5e,.5);sfx('fall',.5);shaking=max(shaking,.1)
}
function ztyrant(n,t,c){
 const g=guard,z=zrun,def=fauna.tyrant;
 n.age=(n.age||0)+t;n.hurt=max(0,n.hurt-t);n.rammed=max(0,n.rammed-t);n.smash=max(0,n.smash-t);n.frozen=max(0,n.frozen-t);
 if(n.wind>0)n.wind=max(0,n.wind-t);
 if(n.spawn>0){n.spawn=max(0,n.spawn-t);return}
 if(!n.zs1&&n.hp<n.top*.7){n.zs1=1;zsummon(n,4);zmsg(z,'暴君怒吼 · 尸群增援',2.2)}
 if(!n.zs2&&n.hp<n.top*.4){n.zs2=1;zsummon(n,5);zmsg(z,'暴君狂暴 · 注意冲锋',2.2)}
 n.zt=(n.zt==null?1.5:n.zt)-t;
 const dx=c.x-n.x,dz=c.z-n.z,dist=hypot(dx,dz),heading=atan2(dx,dz);
 n.y=damp(n.y,terrainDeck(n.x,n.z),8,t);
 if(n.zst==='stun'){
   if(n.zt<=0){n.zst='';n.zt=1.2}
   return
 }
 if(n.zst==='slam'){
   if(n.zt<=0){n.zst='';n.zt=2.3}
   else{n.a+=ang(n.a,heading)*clamp(t*4);n.walk+=t*1.6}
   return
 }
 if(n.zst==='charge'){
   const sp=15.5;let nx=n.x+sin(n.za)*sp*t,nz=n.z+cos(n.za)*sp*t;
   n.a=n.za;n.walk+=t*sp*2.6;
   const wall=obAt(nx,n.y,nz,n.radius*.6,n.height*.55)||nx<CDTerrain.left+2||nx>CDTerrain.right-2||nz<CDTerrain.top+2||nz>CDTerrain.bottom-2;
   if(wall){
     n.zst='stun';n.zt=1.8;zmsg(z,'暴君撞墙硬直 · 集火',1.8);
     const p=V(n.x,n.y+2.3,n.z);for(let i=0;i<12;i++)spark(p,rr(2,6.5),0xffc86a);
     sfx('impact',.8);shaking=max(shaking,.13);ring(p,7,0xffb347,.3)
   }else{n.x=nx;n.z=nz}
   if(!n.zhit&&hypot(c.x-n.x,c.z-n.z)<2.3+n.radius*.4){n.zhit=1;hurtHero(def[6]*.8*monsterDamageScale,n.x,n.z,'tyrant')}
   if(n.zt<=0){n.zst='';n.zhit=0;n.zt=1.5}
   return
 }
 n.a+=ang(n.a,heading)*clamp(t*4.6);
 const speed=def[2]*(n.hp<n.top*.4?1.28:1)*(n.frozen>0?.36:1);
 if(dist>n.radius+2.2){
   let nx=n.x+sin(n.a)*speed*t,nz=n.z+cos(n.a)*speed*t;
   if(obAt(nx,n.y,nz,n.radius*.62,n.height*.55)||obAt(nx,n.y,nz,n.radius*.62,1.6)){
     if(!obAt(n.x,n.y,nz,n.radius*.62,1.6))nx=n.x;else if(!obAt(nx,n.y,n.z,n.radius*.62,1.6))nz=n.z;else{nx=n.x;nz=n.z}
   }
   n.x=clamp(nx,CDTerrain.left+2,CDTerrain.right-2);n.z=clamp(nz,CDTerrain.top+2,CDTerrain.bottom-2);
   n.walk+=t*speed*2.5
 }
 if(n.zt<=0&&n.frozen<.42){
   if(dist<6.2){
     n.zst='slam';n.zt=1.02;n.wind=1.02;n.windTotal=1.02;
     warnAt(n,n.x,n.y,n.z,6.5,1.02,def[6]*1.35,'stomp');
     tone(126,44,.6,.14,'triangle')
   }else if(dist<30&&dist>7.5){
     n.zst='charge';n.zt=1.3;n.za=heading;n.zhit=0;
     zmsg(z,'暴君冲锋！横向闪避',1.4);tone(150,60,.5,.12,'triangle')
   }else n.zt=.5
 }
}

/* ── main tick (called from battleTick when guard.zombie) ──────────────── */
function zombieTick(t,elapsed){
 const g=guard,z=zrun;
 if(!g||!z||!g.zombie)return;
 if(cursorPanel)return; // 指针锁定丢失、快捷面板显示时冻结尸潮与计时
 if(g.ended==='lost'||z.phase==='dead'||g.hp<=0){g.ended='lost';zdown();return}
 g.time+=t;g.playTime+=t;z.time+=t;
 battleEffects(t);
 const c=vehicle||player;
 if(z.msgT>0)z.msgT=max(0,z.msgT-t);
 if(z.comboT>0){z.comboT-=t;if(z.comboT<=0)z.combo=0}
 for(const [id,n] of z.alive)if(n.dead){z.alive.delete(id);zkill(n)}
 if(z.phase==='clear'){
   z.clearT-=t;
   if(z.clearT<=0){zopenHouse();return}
 }else if(z.phase==='win'){
   z.winT-=t;
   if(z.winT<=0){zwin();return}
 }else if(z.phase==='fight'){
   if(z.bossPending>0){
     z.bossPending-=t;
     if(z.bossPending<=0){
       const n=zspawn('tyrant');n.isBoss=1;n.hp=n.top=fauna.tyrant[1];z.boss=n;g.boss=n;
       zmsg(z,'暴君降临！',2.6);g.safe=max(g.safe,1.6);shaking=max(shaking,.14);tone(88,52,.9,.16,'triangle')
     }
   }
   z.spawnT-=t;
   if(z.spawnT<=0&&z.alive.size<z.cap&&(z.goal<=0||z.spawned<z.goal)&&!z.bossPending){
     zspawn(zpickKind());z.spawned++;
     z.spawnT=z.rate*rr(.72,1.3)*(z.alive.size<3?.62:1)
   }
   z.supplyT-=t;
   if(z.supplyT<=0){zsupply();z.supplyT=max(7,15*(1-.13*z.up.supply))*rr(.85,1.15)}
 }
 for(const n of monsters){
   if(n.dead||!n.zombie)continue;
   if(n.kind==='tyrant'){ztyrant(n,t,c);continue}
   if(n.kind==='spitter')zspit(n,t,c);
   creatureMotion(n,t,c)
 }
 tickHazards(t,c);
 for(let i=monsters.length-1;i>=0;i--)if(monsters[i].dead)monsters.splice(i,1);
 tickCargo(t);
 if(g.ended==='lost'){zdown();return}
}

/* ── drops ─────────────────────────────────────────────────────────────── */
function zombieCollect(p){
 const g=guard,z=zrun;if(p.taken)return;
 p.taken=true;if(!z)return;
 let msg='',col='#8bffcf';
 if(p.k==='zpart'){
   const i=p.val;z.parts[i]=min(99,z.parts[i]+1);msg='+1 '+Z_PARTS[i].name;col=zhex(Z_PARTS[i].color);
   tone(620+i*60,930+i*70,.13,.06,'sine')
 }else if(p.k==='zsup'){
   if(p.val==='med'){const add=min(g.maxHP-g.hp,40);g.hp+=add;msg='医疗包 · 生命 +'+add;col='#7dffb0'}
   else if(p.val==='ammo'){g.clip=g.gear.cap;g.reload=0;g.buff=min(12,g.buff+6);msg='弹药箱 · 弹药补满';col='#ffd166'}
   else{const i=floor(nextRoll()*4);z.parts[i]=min(99,z.parts[i]+1);msg='补给 · '+Z_PARTS[i].name+' +1';col=zhex(Z_PARTS[i].color)}
   tone(540,860,.18,.07,'sine');sfx('chime')
 }
 g.bloom=.2;
 if(msg)floatLabel(p,msg,col,1.05)
}
function zombieDrawCargo(p){
 const col=p.k==='zpart'?Z_PARTS[p.val].color:p.val==='med'?0x5cff9d:p.val==='ammo'?0xffc94a:0x9ddcff;
 const y=p.y+(p.moving?0:sin(sim*3.1+p.id)*.08);
 ridges.add(trs(m1,p.x,y,p.z,.4,.62,.4,sim*1.6+p.id,.12),col,7);
 ridges.add(trs(m1,p.x,y+.17,p.z,.2,.2,.2,-sim*1.2+p.id*.5,.4),0xffffff,7);
 billboard(p.x,y-.12,p.z,2.2,col,.42,3)
}

/* ── HUD ───────────────────────────────────────────────────────────────── */
function zHudDom(){
 const old=$('zHud');if(old)old.remove();
 const el=document.createElement('div');el.id='zHud';
 el.innerHTML='<div class="zTop">'+
   '<div class="zWaveBox"><span class="zTag">丧尸围城</span><b id="zWave"></b><div class="zSub"><span id="zGoal"></span><i></i><span id="zTime"></span></div></div>'+
   '<div class="zBoss" id="zBoss" hidden><span id="zBossName">暴君</span><div class="zBar"><i id="zBossFill"></i></div></div>'+
   '<button type="button" class="zPauseBtn" id="zPauseBtn" aria-label="暂停菜单"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8.5 5.5v13M15.5 5.5v13"/></svg></button>'+
   '<div class="zPpBox"><b id="zPp">0</b><span>PP</span></div>'+
 '</div>'+
 '<div class="zCombo" id="zCombo"></div>'+
 '<div class="zMsg" id="zMsg"></div>'+
 '<div class="zBottom">'+
   '<div class="zLife"><div class="zMeter"><i id="zHpFill"></i></div><div class="zMeter ward"><i id="zWardFill"></i></div><div class="zNums"><span id="zHpNum"></span><span id="zWardNum"></span></div></div>'+
   '<div class="zGear"><div class="zParts" id="zParts"></div><div class="zMods" id="zMods"></div></div>'+
   '<div class="zAmmoBox"><b id="zAmmo"></b><span id="zWeapon">拳头</span></div>'+
 '</div>'+
 '<div class="zTouch">'+
   '<button type="button" class="zTb zReload" id="zReloadBtn" aria-label="装填弹药"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 12a8 8 0 1 1-2.34-5.66"/><path d="M20 4v5h-5"/></svg><span>装填</span></button>'+
   '<button type="button" class="zTb zPulse" id="zPulseBtn" aria-label="震退丧尸"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="2.6"/><path d="M12 3.5v3M12 17.5v3M3.5 12h3M17.5 12h3M6 6l2.1 2.1M15.9 15.9 18 18M18 6l-2.1 2.1M8.1 15.9 6 18"/></svg><span>震退</span><i id="zPulseCd"></i></button>'+
 '</div>';
 document.body.appendChild(el);
 const tap=(id,down)=>{
   const b=$(id);if(!b)return;
   b.addEventListener('pointerdown',e=>{
     e.preventDefault();e.stopPropagation();bootSound();
     try{b.setPointerCapture(e.pointerId)}catch{}
     b.classList.add('down');if(down)down(e)
   });
   for(const ty of ['pointerup','pointercancel','lostpointercapture'])b.addEventListener(ty,()=>b.classList.remove('down'));
   b.addEventListener('contextmenu',e=>e.preventDefault())
 };
 tap('zReloadBtn',()=>{if(guard?.zombie&&!gate)refill()});
 tap('zPulseBtn',()=>{if(guard?.zombie&&!gate)pulseGuard()});
 tap('zPauseBtn',()=>{if(guard?.zombie&&!gate&&!paused)zombieOpenMenu('main')})
}
function zput(id,v){const el=$(id);if(el&&el.textContent!==v)el.textContent=v}
function zfill(id,p){const el=$(id);if(!el)return;const v=(clamp(p)*100).toFixed(1)+'%';if(el.style.width!==v)el.style.width=v}
function zombieHUD(){
 const g=guard,z=zrun;if(!g||!z)return;
 if(frame%4===0||frame<3){closestActors();syncUI()}
 // Old browsers lack CSS :has(); mirror the touch layout with a body class.
 const zTouch=typeof touchUI!=='undefined'&&touchUI;
 if(document.body.classList.contains('zombie-touch')!==zTouch)document.body.classList.toggle('zombie-touch',zTouch);
 const cfg=Z_WAVES[z.wave-1]||Z_WAVES[0];
 zput('zWave',(z.wave>=4?'终章 · ':'第 '+z.wave+' 章 · ')+cfg.name);
 if(z.wave>=4&&z.goal<=0)zput('zGoal','击杀 '+z.waveKills);
 else zput('zGoal','尸潮 '+min(z.waveKills,z.goal)+' / '+z.goal);
 zput('zTime',minute(z.time));
 zput('zPp',String(z.pp));
 zput('zCombo',z.combo>1?'×'+z.combo+' 连击　伤害 +'+round(min(1.5,z.combo*.04)*100)+'%':'');
 const cb=$('zCombo');
 if(cb){cb.classList.toggle('hot',z.combo>=8);cb.style.opacity=z.combo>1?String(clamp(z.comboT/.9,.15,1)):'0'}
 zput('zHpNum',g.hp+' / '+g.maxHP);zput('zWardNum','护盾 '+ceil(g.ward)+' / '+g.maxWard);
 zfill('zHpFill',g.hp/g.maxHP);zfill('zWardFill',g.maxWard?g.ward/g.maxWard:0);
 zput('zAmmo',g.slot===4?'近战':g.slot===2?'∞':g.reload>0?'装填中…':(g.clip+' / '+g.gear.cap));
 zput('zWeapon',g.slot===4?'拳头 · 暂停买枪':g.slot===2?nova.name:g.gear.name);
 const rbtn=$('zReloadBtn');if(rbtn)rbtn.classList.toggle('off',g.reload>0||!g.gear||g.clip>=g.gear.cap);
 const pbtn=$('zPulseBtn');if(pbtn){const onCd=g.pulse>0;pbtn.classList.toggle('off',onCd);const ce=$('zPulseCd');if(ce)ce.textContent=onCd?String(ceil(g.pulse)):''}
 if(z._parts!==z.parts.join(',')){
   z._parts=z.parts.join(',');
   const pe=$('zParts');
   if(pe)pe.innerHTML=Z_PARTS.map((p,i)=>'<span style="--c:'+zhex(p.color)+'">'+p.name+'<b>'+z.parts[i]+'</b></span>').join('')
 }
 const modKey=Z_MODS.map(m=>z.mods[m.key]?1:0).join('');
 if(z._mods!==modKey){
   z._mods=modKey;
   const me=$('zMods');
   if(me)me.innerHTML=Z_MODS.map(m=>'<span class="'+(z.mods[m.key]?'on':'')+'">'+m.name.slice(0,2)+'</span>').join('')
 }
 const boss=g.boss||z.boss,be=$('zBoss');
 if(be){
   const show=!!boss&&!boss.dead;be.hidden=!show;
   if(show){zput('zBossName',(boss.name||'暴君')+(boss.hp<boss.top*.4?' · 狂暴':''));zfill('zBossFill',boss.hp/boss.top)}
 }
 zput('zMsg',z.msgT>0?z.msg:'');
 const me=$('zMsg');if(me)me.style.opacity=z.msgT>0?String(clamp(z.msgT/.45,0,1)):'0';
 drawMarkers()
}

/* ── safe house / menus ────────────────────────────────────────────────── */
function zupCost(u,lv){return max(10,round(u.cost*Math.pow(1.55,lv)/10)*10)}
function zrenderHouse(){
 const z=zrun,g=guard;if(!z)return;
 const cfg=Z_WAVES[z.wave-1],next=Z_WAVES[z.wave]||null;
 const chips=Z_PARTS.map((p,i)=>'<span style="--c:'+zhex(p.color)+'">'+p.name+'<b>'+z.parts[i]+'</b></span>').join('');
 const ups=Z_UPS.map(u=>{
   const lv=z.up[u.key]||0,cost=zupCost(u,lv),maxLv=5,off=lv>=maxLv||z.pp<cost;
   return '<button type="button" class="zCard'+(lv>=maxLv?' max':'')+'" data-go="zbuy-'+u.key+'"'+(off?' disabled':'')+'>'+
     '<span class="zCardName">'+u.name+'<em>Lv.'+lv+' / '+maxLv+'</em></span><small>'+u.desc+'</small><b class="zCost">'+(lv>=maxLv?'已满级':cost+' PP')+'</b></button>'
 }).join('');
 const mods=Z_MODS.map(m=>{
   const have=z.mods[m.key],can=!have&&m.need.every((n,i)=>z.parts[i]>=n);
   const need=m.need.map((n,i)=>n?'<i style="color:'+zhex(Z_PARTS[i].color)+'">'+Z_PARTS[i].name+' ×'+n+'</i>':'').filter(Boolean).join('');
   return '<button type="button" class="zCard zMod'+(have?' have':'')+'" data-go="zcraft-'+m.key+'"'+(have||!can?' disabled':'')+'>'+
     '<span class="zCardName">'+m.name+'<em>'+(have?'已装备':'改装')+'</em></span><small>'+m.desc+'</small><b class="zNeed">'+need+'</b></button>'
 }).join('');
 openSheet('zhouse','<div class="window zombieHouse"><div class="eyebrow">SAFE HOUSE　/　安全屋</div><h2>第 '+z.wave+' 章 · '+cfg.name+' 已肃清</h2>'+
   '<p class="zLead">尸潮暂时退去。用 PP 强化自身，把捡到的零件改装成组合武器，然后迎接下一波。</p>'+
   '<div class="zWallet"><b>PP <span>'+z.pp+'</span></b><div class="zChips" id="zHouseParts">'+chips+'</div></div>'+
   '<h3 class="zH3">强化</h3><div class="zGrid">'+ups+'</div>'+
   '<h3 class="zH3">改装台</h3><div class="zGrid">'+mods+'</div>'+
   '<button type="button" class="launch" data-go="znext">'+(next?'出发 · 第 '+(z.wave+1)+' 章：'+next.name:'出发 · 终章：暴君')+' <small>ENTER</small></button>'+
   '<div class="otherModes"><button type="button" data-go="zquit">放弃并退出</button></div></div>');
 const b=$('sheet').querySelector('[data-go="znext"]');b?.focus?.({preventScroll:true})
}
function zombieHelp(){
 const touch=typeof touchUI!=='undefined'&&touchUI;
 const fight=touch?
  '<section><h3>战斗</h3>'+
  '<div><b>左摇杆</b><span>移动，推到底奔跑</span></div><div><b>拖动画面</b><span>转向瞄准</span></div>'+
  '<div><b>右下准星键</b><span>按住连射</span></div><div><b>装填</b><span>装填弹药</span></div>'+
  '<div><b>震退</b><span>震退周围丧尸并短暂冻结</span></div><div><b>跳跃键</b><span>跳跃</span></div>'+
  '<div><b>右上暂停键</b><span>暂停菜单 / 退出</span></div></section>'
 :'<section><h3>战斗</h3>'+
  '<div><b>WASD / Shift</b><span>移动 / 慢走</span></div><div><b>鼠标 / 左键</b><span>瞄准 / 开火（按住连射）</span></div>'+
  '<div><b>R</b><span>装填弹药</span></div><div><b>Q</b><span>震退周围丧尸并短暂冻结</span></div>'+
  '<div><b>空格</b><span>跳跃</span></div><div><b>X / O</b><span>切换视角 / 声音</span></div>'+
  '<div><b>Esc / H</b><span>暂停菜单</span></div></section>';
 return '<header class="pauseTop"><h2 id="pauseTitle">'+pauseIcon('controls')+'丧尸版操作</h2><button type="button" data-go="zmain">'+pauseIcon('back')+'返回</button></header>'+
  '<div class="controlList">'+fight+
  '<section><h3>丧尸版玩法</h3>'+
  '<div><b>四章尸潮</b><span>清完三章尸群后，终章迎战暴君。连续击杀累积连击，PP 获取更高。</span></div>'+
  '<div><b>安全屋</b><span>每清完一章可进入安全屋，用 PP 强化体魄、狂暴、铁壁、战术补给。</span></div>'+
  '<div><b>零件与改装</b><span>丧尸会掉落电池、火药、激光管、刀刃，三种零件可在安全屋改装台合成四大组合武器。</span></div>'+
  '<div><b>补给箱</b><span>战斗期间会空投补给箱，靠近自动拾取。危险时先拉开距离，别被尸群围住。</span></div></section></div>'
}
function zombiePausePanel(g){
 const z=zrun,released=typeof cursorPanel!=='undefined'&&cursorPanel,touch=typeof touchUI!=='undefined'&&touchUI;
 return '<header class="pauseTop"><h2 id="pauseTitle">'+pauseIcon('play')+(released?'鼠标已释放':'已暂停')+'</h2><span translate="no">丧尸版 · 第 '+((z&&z.wave)||1)+' 章</span></header>'+
  '<button type="button" class="uiAction" id="zResume" data-go="zresume">'+pauseIcon('play')+'继续战斗</button>'+
  '<div class="pauseGrid"><button type="button" data-go="story">★ 主线任务</button><button type="button" data-go="zshop">装备商店</button><button type="button" data-go="zhelp">'+pauseIcon('controls')+'按键说明</button><button type="button" data-go="zquit">'+pauseIcon('exit')+'退出丧尸版</button></div>'+
  '<div class="zPauseNote">'+(released?'游戏已暂停：点击场景或「继续战斗」重新锁定鼠标':touch?'左摇杆移动 · 拖动瞄准 · 右侧开火 / 装填 / 震退　/　清完一波进入安全屋强化与改装':'左键射击 · R 装填 · Q 震退　/　清完一波进入安全屋强化与改装')+'</div>'
}
function zombieOpenMenu(tab){
 if(!guard?.zombie)return;
 const help=tab==='zhelp'||tab==='controls';
 pausePage=help?'zhelp':'main';
 openSheet('zmenu','<section class="pausePanel" data-page="'+(help?'controls':'main')+'" role="dialog" aria-modal="true" aria-labelledby="pauseTitle">'+(help?zombieHelp():zombiePausePanel(guard))+'</section>');
 const b=$('sheet').querySelector(help?'[data-go="zmain"]':'button');b?.focus?.({preventScroll:true})
}
function zombieAction(action,button){
 const g=guard;
 if(action==='zshop'){Online.market();return true}
 if(action==='zresume'){zombieResume();return true}
 if(action==='zhelp'){zombieOpenMenu('zhelp');return true}
 if(action==='zmain'){zombieOpenMenu('main');return true}
 if(action==='zquit'){zombieQuit();return true}
 if(action==='znext'){
   const z=zrun;if(!z)return true;
   const n=z.wave+1;if(n>4)return true;
   g.hp=min(g.maxHP,g.hp+18+6*z.up.supply);g.ward=g.maxWard;
   closeSheet(true);zstartWave(n);return true
 }
 if(action.startsWith('zbuy-')){
   const z=zrun,u=Z_UPS.find(x=>x.key===action.slice(5));if(!z||!u)return true;
   const lv=z.up[u.key]||0,cost=zupCost(u,lv);
   if(lv>=5||z.pp<cost){sfx('bonk',.4);return true}
   z.pp-=cost;z.up[u.key]=lv+1;
   if(u.key==='body'){g.maxHP+=30;g.hp=min(g.maxHP,g.hp+30)}
   else if(u.key==='rage'){g.power+=.12;g.gear=gearStats(g.path,g.level)}
   else if(u.key==='wall'){g.maxWard+=8;g.ward=g.maxWard}
   else if(u.key==='supply'){g.magnet+=2;g.holster*=.92}
   sfx('chime');zrenderHouse();return true
 }
 if(action.startsWith('zcraft-')){
   const z=zrun,m=Z_MODS.find(x=>x.key===action.slice(7));if(!z||!m)return true;
   if(z.mods[m.key]||!m.need.every((n,i)=>z.parts[i]>=n)){sfx('bonk',.4);return true}
   m.need.forEach((n,i)=>z.parts[i]-=n);z.mods[m.key]=1;
   if(m.key==='laser'){g.power+=.3;g.gear=gearStats(g.path,g.level)}
   sfx('chime');zmsg(z,'已装备 '+m.name+'：'+m.desc,2.6);zrenderHouse();return true
 }
 if(action==='zretry'){zombieRetry();return true}
 if(action==='zagain'){zombieAgain();return true}
 return false
}
function zombieKey(e,k){
 if(k==='Escape'){
   e.preventDefault();
   if(!e.repeat){if(hudPause)playMouse(true);else zombieOpenMenu('main')}
   return true
 }
 if(/^(Key[TWGYVEJUBZFC]|KeyI|Digit[0-9]|F2|Enter|NumpadEnter|Tab)$/.test(k)){e.preventDefault();return true}
 return false
}
function zombieGateKey(e,k){
 if(k==='Tab'||((k==='Enter'||k==='NumpadEnter'||k==='Space')&&e.target?.tagName==='BUTTON'))return false;
 if(gate==='zmenu'){
   e.preventDefault();
   if(!e.repeat&&(k==='Escape'||k==='KeyH'||k==='KeyP'))zombieResume();
   return true
 }
 return false
}

