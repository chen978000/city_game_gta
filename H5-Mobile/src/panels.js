const badges={
 pulse:'<path d="M11 18H64L73 25L68 34H41L36 44H20L24 30H11Z M18 13H34L37 17H18Z"/><path class="cut" d="M18 24H54M27 39H32M59 24H64"/>',
 fan:'<path d="M5 22H26L30 16H73V23H45V26H73V33H31L8 41Z M29 34H42L38 42H30Z"/><path class="cut" d="M10 28H24M36 20H40"/>',
 bolt:'<path fill="none" stroke="currentColor" stroke-width="4" d="M17 7Q66 8 66 26T17 45M24 7L6 26L24 45"/><path d="M8 23H64L60 17L76 26L60 35L64 29H8Z"/>',
 rail:'<path d="M8 22L20 16H44L53 23H67V29H47L40 34H32L26 44H14L17 33H8Z M46 14H72L65 20H56ZM48 33H69L74 38H42Z"/><path class="cut" d="M17 26H39"/>',
 shell:'<path d="M13 22L36 14L61 9L68 28L42 38L24 35Z M13 36H26L17 46H6ZM63 8L71 5L78 24L71 27ZM31 37L42 40L48 48H33Z"/><path class="cut" d="M29 20L35 33M44 15L50 30"/>',
 car:'<path d="M6 34V26L32 23L39 12H57L64 23L74 24V36H67A9 9 0 0 0 49 36H33A9 9 0 0 0 15 36Z M6 21H29V24H6Z"/><circle cx="24" cy="36" r="7"/><circle cx="58" cy="36" r="7"/><path class="cut" d="M42 18H55L58 23H39Z"/>',
 boat:'<path d="M6 27H46L74 20L59 37H16Z M19 24L26 16H36L31 24Z M38 24V11L55 21Z M8 42L23 40L38 43L56 40L75 42L66 46L54 45L38 48L20 44L9 46Z"/>',
 heli:'<path d="M4 12L11 14L16 23L29 25L39 18H60Q73 21 75 34Q74 38 36 36L28 29L8 27Z M48 20V10H20V7H77V10H52V20Z M41 36H46V41H63V36H67V41H75L71 45H36V41H41Z"/><path class="cut" d="M57 23L64 24L68 30H57Z"/>',
 jet:'<path d="M5 11L28 21L39 20L24 4H34L58 20Q73 21 78 26Q74 30 58 32L34 48H24L39 32L28 31L5 41L10 27Z"/><path class="cut" d="M57 26H69M10 26H38"/>'
};
/* @include ui/item-grade.js */
/* @include ui/item-art.js */
function glyph(k){return ItemArt.svg(k)||'<svg class="glyph" viewBox="0 0 82 52" aria-hidden="true">'+badges[k]+'</svg>'}
let sheetWasReleased=false,pausePage='main',pauseParent='';
// A floating street window owns input (paused/gate), while simulation
// and drawing continue. Keep real pause, login, races, the arena and
// solo challenge gates independent of that rule.
const streetWindows=new Set(['match','pack','clothes','phone','fleet','trophy','deskPC','desk','parkLift','receipt','bottle','cake','chalk']);
function liveOverlay(){
 return streetWindows.has(gate)&&!!guard&&!guard.awaitStart&&!guard.ended&&!director&&!viewer&&
   !Online.arena&&!raceDriving()&&(Online.active?!!Online.me?.hp:civilianStreet())
}
let sheetUnlocked=false;
// Reconcile retained DOM nodes with their actual owners. Attribute reads
// only, no layout measurement or forced style resolution in the game loop.
function guardStreetCurtains(){
 if(!guard||guard.awaitStart||guard.ended||director||viewer||$('splash').dataset.stage!=='street')return;
 const sheet=$('sheet'),panel=$('panel'),trip=$('districtPrep');
 if(!gate&&!cursorPanel&&!sheet.hidden)sheet.hidden=true;
 if(!paused&&!panel.hidden)panel.hidden=true;
 if(trip&&!trip.hidden&&!WorldStream.moving)trip.hidden=true;
 if(!$('splash').hidden)$('splash').hidden=true;
 if(document.body.classList.contains('inTransit'))document.body.classList.remove('inTransit')
}
// Street panels that can give movement back immediately. Login, results
// and games with their own controls/exit votes keep ownership of input.
const walkAwaySheets=new Set(['pause','ask','phone','pack','map','fleet','trophy','race','ideas',
 'match','parkLift','desk','deskPC','receipt','bottle','chalk','workshop','clothes','arenaKit']);
function openSheet(name,markup){
 if(name==='auth'||name==='home'||guard?.awaitStart)sheetUnlocked=false;
 if(gate==='pack'&&name!=='pack')Pack.resetDrag();
 if(guard?.awaitStart||name==='home'||name==='auth'||padActive||touchUI)usingHud=false;
 if(cursorPanel){if(!guard?.awaitStart)usingHud=true;hideCursorPanel()}
 if(padActive&&name!==gate)PadMenu.reset();
 if(name==='pause'||name==='home')pauseParent='';
 else if(gate==='pause')pauseParent=pausePage;
 if(!gate&&name!=='home'){
   hasControl=armed&&!freeCursor;
   sheetUnlocked=hasControl&&unlockedChoice;
   sheetWasReleased=freeCursor
 }
 gate=name;paused=name!=='home';
 cancelInput();leaveLook(name==='pause'&&!touchUI);$('sheet').className=name;$('sheet').toggleAttribute('data-live',liveOverlay());$('sheet').hidden=false;
 $('sheet').toggleAttribute('data-walk',!!guard&&!guard.awaitStart&&!guard.ended&&!director&&!viewer&&walkAwaySheets.has(name));
 $('sheet').innerHTML=markup;$('sheet').scrollTop=0;
 // Esc uses the main panel in free play and the race panel during a cup.
 // Copy the two-line signature from the cover each time a panel is rebuilt.
 if(name==='pause'&&pausePage==='main'&&!$('sheet').querySelector('.modeSelect')||name==='cup'&&(race?.cup||race?.course)&&!race.finished){
   const credit=document.querySelector('#splash .loadCredit');
   $('sheet').querySelector('.pausePanel,.cupPage')?.append(credit.cloneNode(true))
 }
 if(padActive)PadHud.activity();
 if(name!=='home')updateSound();
 if(window.parkLanguage.en)UI.refresh($('sheet'))
}
function closeSheet(force=false){
 const resuming=force&&gate==='pause';
 if(gate==='pack')Pack.resetDrag();
 if(gate==='map'){closeCityView();fromAtlas=false}
 if(!force&&guard&&(pauseParent||guard.awaitStart)){
   openMenu(pauseParent||'main');return
 }
 pauseParent='';

 gate='';paused=false;$('sheet').hidden=true;$('sheet').removeAttribute('data-live');$('sheet').innerHTML='';
 cancelInput();canvas.focus({preventScroll:true});syncUI();
 if(padActive)Controller.resume();
 else if(usingHud||hudPause||sheetWasReleased&&!force)leaveLook();
 else if(sheetUnlocked&&hasControl&&!touchUI&&mouseMode&&!guard?.awaitStart&&!guard?.lockRetry){
   freeCursor=false;unlockedChoice=denied=armed=true;resetMouseDelta();syncLook()
 }
 else if((force||hasControl)&&!touchUI&&mouseMode)playMouse(resuming||!!guard?.awaitStart);
 sheetUnlocked=hasControl=sheetWasReleased=false;prev=performance.now();updateSound();
}
function resumeGame(){
 const solo=window.parkOnline&&guard?.awaitStart&&!Online.active;
 if(solo){
   window.parkStep?.('solo');
   if(!StreetStart.ready){StreetStart.start('resume');$('sheet').hidden=true;return}
   StreetStart.game()
 }
 if((Online.hosted||touchUI)&&guard)guard.awaitStart=false;
 if(touchUI){usingHud=false;sheetWasReleased=false;leaveLook(false)}
 // Resume from a trusted click so browsers can grant pointer lock.
 hudPause=false;closeSheet(true);
 if(solo)enterSoloBoost()
}
function resumeUnlocked(){
 guard.awaitStart=guard.lockRetry=false;
 guard.compatibleLook=true;
 hudPause=false;hasControl=false;pauseParent='';sheetWasReleased=false;closeSheet();
 freeCursor=usingHud=false;unlockedChoice=denied=armed=true;syncLook()
}
function homeScreen(){
 openSheet('home','<div class="brandHome"><svg><use href="#i-wave"/></svg><span>GTA行动：丧尸+1</span><small>开放世界</small></div>'+
 '<div class="homeActions">'+(window.park233?'<button class="cityHome" data-go="platform-account">233 账号</button>':'')+'<button class="cityHome" data-go="tour"><svg><use href="#i-play"/></svg>玩法演示</button><button class="cityHome" data-go="atlas"><svg><use href="#i-pin"/></svg>城市导览</button></div><div class="homeBody"><div class="issue"><i></i>自由都市 · 无限可能　/　SEASON 01</div>'+
 '<h1 translate="no" class="homeTitle">'+(window.parkLanguage.en?'GTA Action: <span>Zombie+1</span>':'GTA行动：<span>丧尸+1</span>')+'</h1><p>打工赚钱、飙车竞速、吃火锅、买房建家。<br>开飞机、骑巨龙、激战丧尸，这座城市由你做主！</p>'+
 '<div class="chooseDifficulty">'+levels.map((a,i)=>'<button data-go="diff'+i+'" class="'+(difficulty===i?'picked':'')+'" aria-pressed="'+(difficulty===i)+'">'+a.title+'</button>').join('')+'</div>'+
 '<button class="launch" data-go="start"><svg><use href="#i-play"/></svg>开始游戏 <small>ENTER</small></button>'+
 '<div class="otherModes"><button data-go="sea">'+glyph('boat')+'海洋探险</button><button data-go="boost"><svg><use href="#i-cube"/></svg>火力全开</button><button data-go="zombie" class="zombieHome"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3a5 5 0 0 1 5 5v2l2 1v4l-2 1v4H7v-4l-2-1v-4l2-1V8a5 5 0 0 1 5-5Zm-2.2 7v2.2h1.8V10zm2.6 0v2.2H14V10zM10 16l.8 3 1.2-2 1.2 2 .8-3Z" fill="currentColor" stroke="none"/></svg>丧尸围城</button></div></div>'+
 '<div class="issueFoot">自由探索　/　百变载具　·　城市生活　·　末日生存</div>'+
 '<div class="monsterTag"><i></i> 终极挑战 <strong>烬羽 · 天龙</strong></div>')
}
let fleetTrialTimer=0;
function showFleetIssue(msg){
 const box=$('sheet')?.querySelector('.fleetBox .fleetIssue');
 if(box){box.textContent=msg||'';if(msg)box.scrollIntoView({block:'nearest'})}
 if(msg)toast(msg,3)
}
function openFleet(){
 if(Online.active)return MotorNet.open('garage');
 const g=guard||libre,ads=window.parkRewards,adReady=!!ads?.ready;
 clearInterval(fleetTrialTimer);
 let html='<div class="window fleetBox"><div class="eyebrow">FLEET　 /　 京州支援站</div><h2>调度载具</h2><p>已拥有的载具优先显示，点商城车辆可查看详情和送车。</p><div class="fleetIssue" role="status"></div>';
 const groups=[[],[]],add=(owned,card)=>groups[owned?0:1].push(card);
 let hasTrial=false;
 function offer(i,van=false){
  const index=van?5:i,def=van?{name:carNames[35],hint:'五挡后驱，和越野车共用调度时间'}:rigs[i];
  const owned=dispatchOwned(g,index),trial=owned?0:dispatchTrialUntil(index);
  if(trial)hasTrial=true;
  const active=vehicle?.support===i&&!vehicle.wyrm,rest=g.ready[i]>0;
  const hardDisabled=active||rest&&(owned||trial>0)||(!owned&&!trial&&!!ads?.busy);
  const adLocked=!owned&&!trial&&!adReady&&!ads?.busy;
  const state=active?(i===0&&van!==(vehicle.style===35)?'调度中':owned?'驾驶中':'试用中'):
    owned?(rest?ceil(g.ready[i])+'s':'调度 →'):
    trial?(rest?ceil(g.ready[i])+'s':'试用调度 · <span data-trial-cd="'+index+'">'+ceil((trial-Date.now())/1000)+'</span>s'):
    adReady?(ads.busy?'视频播放中…':'看广告试用 1 分钟'):adRetryLabel();
  const hint=owned?def.hint:trial?'试用中 · '+def.hint:adReady?'未拥有 · 观看激励视频可试用 1 分钟':'观看激励视频可试用 1 分钟';
  const grade=van?ItemGrade.vehicle(35):ItemGrade.ride(i===0?4:i+14);
  const dKey=dispatchKey(index),iapSku=!owned&&typeof IapCatalog!=='undefined'&&IapCatalog.isRmbSellable('dispatch',dKey)?IapCatalog.dispatch(dKey):null;
  const rmbOn=!!(iapSku&&IapCatalog.rmbEnabled());
  const pState=rmbOn?(IapCatalog.orderState?.(iapSku.productCode)||(IapCatalog.isPending(iapSku.productCode)?'pending':null)):null;
  const rmbBtn=iapSku?(rmbOn?'<button class="rmbBtn" data-go="iap-dispatch-'+dKey+'" '+(pState?'disabled':'')+'>'+(pState==='inflight'?'支付处理中…':pState?'订单待核验':iapSku.yuan+' 元购买')+'</button>':
    '<button class="rmbBtn rmbLocked" data-go="iap-dispatch-'+dKey+'">'+iapSku.yuan+' 元 · '+IapCatalog.lockedLabel()+'</button>'):'';
  const rideBtn='<button class="ride'+(adLocked?' adLocked':'')+'" data-grade="'+grade+'" data-go="ride'+index+'" '+(hardDisabled?'disabled':'')+'><div class="rideIcon" style="color:'+ItemGrade.hud(grade)+'">'+glyph(van?'van':['jeep','boat','heli','jet'][i])+'</div><div><b style="color:'+ItemGrade.hud(grade)+'">'+(index+1)+'　'+def.name+'</b><p>'+hint+'</p></div><span>'+state+'</span></button>';
  add(owned,rmbBtn?'<div class="fleetRow">'+rideBtn+rmbBtn+'</div>':rideBtn)
 }
 for(let i=0;i<4;i++)offer(i);
 if(guard&&!guard.free){
   if(!dispatchOwned(g,4)&&dispatchTrialUntil(4))hasTrial=true;
   add(dispatchOwned(g,4),Firefriend.card(g))
 }
 offer(0,true);
 for(const item of MotorNet.storeCars()){
   const {owned,name,grade}=item,style=Number(item.id);
   const sku=IapCatalog.vehicle(style);
   const rmbSellable=!owned&&typeof IapCatalog!=='undefined'&&IapCatalog.isRmbSellable('vehicle',style)&&sku;
   const rmbOn=!!(rmbSellable&&IapCatalog.rmbEnabled());
   const pState=rmbOn?(IapCatalog.orderState?.(sku.productCode)||(IapCatalog.isPending(sku.productCode)?'pending':null)):null;
   const rmbBtn=rmbSellable?(rmbOn?'<button class="rmbBtn" data-go="iap-vehicle-'+style+'" '+(pState?'disabled':'')+'>'+(pState==='inflight'?'支付处理中…':pState?'订单待核验':sku.yuan+' 元购买')+'</button>':
     '<button class="rmbBtn rmbLocked" data-go="iap-vehicle-'+style+'">'+sku.yuan+' 元 · '+IapCatalog.lockedLabel()+'</button>'):'';
   const rideBtn='<button class="ride" data-grade="'+grade+'" data-go="sport'+style+'"><div class="rideIcon" style="color:'+ItemGrade.hud(grade)+'">'+glyph('car')+'</div><div><b style="color:'+ItemGrade.hud(grade)+'">'+name+'</b><p>'+item.tag+' · '+(owned?'点击查看或送车':item.price.toLocaleString()+' 金币')+'</p></div><span>'+(owned?'已拥有':item.trial>Date.now()?'试用中':'详情 / 试用 →')+'</span></button>';
   add(owned,rmbBtn?'<div class="fleetRow">'+rideBtn+rmbBtn+'</div>':rideBtn)
 }
 html+=groups.map((rows,i)=>rows.length?'<div class="subNote">'+(i?'更多载具':'已拥有')+' · '+rows.length+'</div><div class="garage">'+rows.join('')+'</div>':'').join('');
 openSheet('fleet',html+'<div class="subNote">快艇优先在附近水域下水　 ·　 试用按现实时间计时，到期自动收回</div><button class="back" data-go="resume">返回游戏'+(padActive?'　B':touchUI?'':'　Esc')+'</button></div>');
 if(hasTrial){
   fleetTrialTimer=setInterval(()=>{
     if(gate!=='fleet'||$('sheet').hidden){clearInterval(fleetTrialTimer);return}
     let expired=false;
     for(const el of $('sheet').querySelectorAll('[data-trial-cd]')){
       const idx=Number(el.dataset.trialCd),end=dispatchTrialUntil(idx);
       if(!end){expired=true;break}
       el.textContent=ceil((end-Date.now())/1000)
     }
     if(expired){clearInterval(fleetTrialTimer);openFleet()}
   },1000)
 }
}
if(typeof window!=='undefined'&&typeof window.addEventListener==='function'){
 for(const ev of ['park233-rewards','park233-iap','park233-account']){
  window.addEventListener(ev,()=>{if(gate==='fleet'&&!$('sheet').hidden)openFleet()})
 }
}
function resultScreen(){
 const g=guard,won=g.ended==='won';if(won){[392,492,587,784,986].forEach((a,i)=>tone(a,a,.62,.115,'triangle',i*.091))}else tone(228,49,.93,.122);
 if(!won)return showRescue();
 const items=[['击退首领',(g.done+(g.dragonWave?1:0))+' 位'],['击退异兽',g.kills],['最高连击','×'+g.best],['战斗用时',minute(g.playTime)],['最终等级','LV '+g.level],['摧毁构件',stats.broken]];
 openSheet('result','<div class="window finalBox"><div class="eyebrow">'+(won?'VICTORY　 /　 守城成功':'DEBRIEF　 /　 防线失守')+'</div><h2>'+(won?'蓉城重见晴空':'再战一次')+'</h2><p>'+(won?'五轮守卫完成。继续探索时可以保留本局装备。':'最后遭遇 '+(fauna[g.from]?.[0]||'异兽')+'。试试震退、调度载具或换一条强化路线。')+'</p><div class="summary">'+items.map(([n,v])=>'<div><small>'+n+'</small><b>'+v+'</b></div>').join('')+'</div><div class="subNote">'+g.gear.name+'　 /　 '+g.setting.title+'　 /　 积分 '+score.toLocaleString('en-US')+'</div><button class="launch" data-go="'+(won?'again':'start')+'">'+(won?'带着战利品继续':'重新出发')+' <small>ENTER</small></button><div class="otherModes"><button data-go="endless">开启无尽  ∞</button><button data-go="home">主菜单</button></div></div>')
}
function again(){
 const g=guard;if(!g||g.ended!=='won')return;
 g.phase='ready';g.wonCycle=false;g.boss=null;g.bossPos=null;plusLife(g,g.maxHP);g.ward=g.maxWard;g.ended='';g.finish=0;g.safe=2;
 for(let a of [monsters,hazards,podShots])a.length=0;
 syncGuard();closeSheet(true);toast(g.emberPact?(padActive?'方向键 ↑ 召唤天龙，靠近后按 Y 骑乘':touchUI?'调度载具 · 召唤天龙，走近后骑乘':'按 G 再按 5 召唤烬羽 · 靠近后按提示骑乘'):'装备已保留，可提前开启下一轮',4.7)
}

