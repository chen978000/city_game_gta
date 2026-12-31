// V3.8.1 Growth, Daily Tasks (Beijing midnight rollover), Independent Titles,
// and Achievement Rewards. Bounded scalar state only; safe for old saves.
const DAILY_CHEST_REWARD=500;
const dailySpec=[
 ['walk','街头漫步','walk',300,120,'m','步行探索街区，跳过传送和飞行距离。'],
 ['sell','电话销售','sell',2,150,'通','拨打名单里的销售电话并等待通话结算。'],
 ['courier','蓉城跑腿','courier',1,180,'单','接取跑腿订单并送达包裹。'],
 ['drive','自由驾驶','drive',500,160,'m','驾驶街头任意车辆，跳过传送距离。'],
 ['mob','清理异兽','mob',5,200,'只','参与街区挑战并击退异兽。']
];
const titleCatalog=[
 ['rookie','街区新人','完成主线第 10 章（或旧档已拥有该称号）'],
 ['walker','蓉城漫行','完成主线第 5 章或累计完成 1 项每日任务'],
 ['worker','靠谱打工人','完成主线第 20 章或累计完成 5 项每日任务'],
 ['racer','街头车手','完成主线第 30 章或完成一场城市计时赛'],
 ['guardian','蓉城守卫','完成主线第 40 章或击败一次挑战首领'],
 ['collector','勋章达人','累计达成 10 枚街区成就'],
 ['legend','蓉城传奇','完成主线第 50 章']
];
function beijingDay(ms=Date.now()){
 const d=new Date(ms+28800000);
 return d.getUTCFullYear()+'-'+String(d.getUTCMonth()+1).padStart(2,'0')+'-'+String(d.getUTCDate()).padStart(2,'0')
}
function validDayStr(s){return typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)}
function freshDailyTasks(){return dailySpec.map(([id])=>({id,n:0,claimed:false}))}
function ensureDaily(g=guard,ms=Date.now()){
 if(!g)return null;
 const today=beijingDay(ms);
 let d=g.daily;
 if(!d||typeof d!=='object'||!Array.isArray(d.tasks)){
  d=g.daily={day:today,highDay:today,tasks:freshDailyTasks(),chestClaimed:false,seenOrders:[],totalDone:0}
 }
 if(!validDayStr(d.day))d.day=today;
 if(!validDayStr(d.highDay))d.highDay=d.day;
 if(!Array.isArray(d.seenOrders))d.seenOrders=[];
 if(!Number.isSafeInteger(d.totalDone)||d.totalDone<0)d.totalDone=0;
 // Normalize task rows against current spec without dropping valid counts
 const byId=Object.create(null);
 for(const row of d.tasks)if(row&&typeof row.id==='string')byId[row.id]=row;
 d.tasks=dailySpec.map(([id,, ,target])=>{
  const old=byId[id];
  return {id,n:old&&Number.isFinite(old.n)&&old.n>0?min(target,old.n):0,claimed:!!old?.claimed}
 });
 d.chestClaimed=!!d.chestClaimed;
 // Rollover only moves forward in Beijing calendar dates (blocks clock rollback resets)
 if(today>d.highDay){
  d.day=today;d.highDay=today;d.tasks=freshDailyTasks();d.chestClaimed=false;d.seenOrders=[];
  saveSoon()
 }else if(d.day>d.highDay){
  d.highDay=d.day
 }
 reconcileDailyChestClaim(g);
 return d
}
function reconcileDailyChestClaim(g=guard){
 if(!g||!g.daily||!g.chests||g.daily.chestClaimed)return false;
 const d=g.daily,attId='att-'+d.day;
 if(typeof hasSettledChest==='function'&&hasSettledChest(g,attId)){
  d.chestClaimed=true;
  return true
 }
 return false
}
function restoreDaily(raw,ms=Date.now()){
 const today=beijingDay(ms);
 if(!raw||typeof raw!=='object')return {day:today,highDay:today,tasks:freshDailyTasks(),chestClaimed:false,seenOrders:[],totalDone:0};
 const day=validDayStr(raw.day)?raw.day:today;
 const highDay=validDayStr(raw.highDay)?(raw.highDay>day?raw.highDay:day):day;
 const byId=Object.create(null);
 if(Array.isArray(raw.tasks))for(const row of raw.tasks)if(row&&typeof row.id==='string')byId[row.id]=row;
 const tasks=dailySpec.map(([id,,,target])=>{
  const old=byId[id];
  return {id,n:old&&Number.isFinite(old.n)&&old.n>0?min(target,old.n):0,claimed:!!old?.claimed}
 });
 const seenOrders=Array.isArray(raw.seenOrders)?raw.seenOrders.filter(x=>typeof x==='string'&&x.length<=64).slice(-32):[];
 const totalDone=Number.isSafeInteger(raw.totalDone)&&raw.totalDone>=0?raw.totalDone:0;
 const d={day,highDay,tasks,chestClaimed:!!raw.chestClaimed,seenOrders,totalDone};
 if(today>d.highDay){
  return {day:today,highDay:today,tasks:freshDailyTasks(),chestClaimed:false,seenOrders:[],totalDone}
 }
 return d
}
function ensureTitles(g=guard){
 if(!g)return {owned:[],equipped:''};
 let t=g.titles;
 if(!t||typeof t!=='object'||!Array.isArray(t.owned)){
  t=g.titles={owned:[],equipped:''}
 }
 const valid=new Set(titleCatalog.map(x=>x[0]));
 t.owned=[...new Set(t.owned.filter(id=>valid.has(id)))];
 if(t.equipped&&!t.owned.includes(t.equipped))t.equipped=t.owned[0]||'';
 return t
}
function ensureTrophyClaims(g=guard){
 if(!g)return [];
 if(!Array.isArray(g.trophyClaimed))g.trophyClaimed=[];
 const seen=new Set();
 g.trophyClaimed=g.trophyClaimed.filter(id=>{
  if(typeof id!=='string'||seen.has(id))return false;
  seen.add(id);return true
 });
 return g.trophyClaimed
}
function titleName(id){return titleCatalog.find(x=>x[0]===id)?.[1]||''}
function activeTitleText(g=guard){
 const t=syncTitles(g);
 return titleName(t.equipped)||g?.mainLedger?.city?.title||''
}
function trophyRewardAmount(a){return a.g===7?300:150}
function syncTitles(g=guard){
 if(!g)return {owned:[],equipped:''};
 const t=ensureTitles(g),city=g.mainLedger?.city||{},hist=city.history||{},d=ensureDaily(g);
 const wonCount=typeof StreetTrophy!=='undefined'&&StreetTrophy.list?StreetTrophy.list().filter(a=>a.won).length:0;
 const checks={
  rookie:(city.i||0)>=10||city.title==='街区新人',
  walker:(city.i||0)>=5||d.totalDone>=1,
  worker:(city.i||0)>=20||d.totalDone>=5,
  racer:(city.i||0)>=30||!!hist.race,
  guardian:(city.i||0)>=40||!!hist.boss,
  collector:wonCount>=10,
  legend:(city.i||0)>=50
 };
 let added=false;
 for(const [id] of titleCatalog){
  if(checks[id]&&!t.owned.includes(id)){t.owned.push(id);added=true}
 }
 if(!t.equipped&&t.owned.length){t.equipped=t.owned[0];added=true}
 if(t.owned.includes('rookie')&&city&&typeof city==='object')city.title='街区新人';
 if(added)saveSoon();
 return t
}
function equipTitle(id){
 const g=guard;
 if(!g||me||inArena)return false;
 const t=syncTitles(g);
 if(id!==''&&!t.owned.includes(id))return false;
 const prev=t.equipped;
 t.equipped=id;
 if(!persistCareer()){if(g.titles)g.titles.equipped=prev;toast('存档写入失败，称号未保存，请检查存储空间后重试',4);return false}
 return true
}
function flashGrowth(text){
 const banner=$('chapterReward');
 if(!banner)return;
 banner.textContent=text;
 banner.hidden=false;
 if(banner.animate)banner.animate([{opacity:0,transform:'translateY(10px)'},{opacity:1,transform:'translateY(0)'}],{duration:220});
 clearTimeout(rewardTimer);rewardTimer=setTimeout(()=>banner.hidden=true,3000)
}
function dailyEvent(kind,qty=1,dedupeKey=''){
 const g=guard;
 if(me||inArena||!g||g.awaitStart||g.ended||g.zombie)return false;
 if(!(qty>0)||!Number.isFinite(qty))return false;
 const d=ensureDaily(g);
 if(dedupeKey){
  const key=String(dedupeKey).slice(0,64);
  if(d.seenOrders.includes(key))return false;
  d.seenOrders.push(key);
  if(d.seenOrders.length>32)d.seenOrders.splice(0,d.seenOrders.length-32)
 }
 const idx=dailySpec.findIndex(x=>x[2]===kind);
 if(idx<0)return false;
 const [id,label,,target,reward]=dailySpec[idx],row=d.tasks[idx];
 if(row.n>=target)return false;
 row.n=min(target,row.n+qty);
 if(row.n>=target){
  d.totalDone=(d.totalDone||0)+1;
  syncTitles(g);
  flashGrowth('★ 每日完成　'+label+'（可领 +'+reward+' 金币）');
  saveSoon()
 }else if(kind!=='walk'&&kind!=='drive')saveSoon();
 return true
}
function dailyReadyCount(g=guard){
 if(!g||g.zombie)return 0;
 const d=ensureDaily(g);
 let n=0;
 for(let i=0;i<dailySpec.length;i++)if(d.tasks[i].n>=dailySpec[i][3]&&!d.tasks[i].claimed)n++;
 return n
}
function dailyDoneCount(g=guard){
 if(!g||g.zombie)return 0;
 const d=ensureDaily(g);
 let n=0;
 for(let i=0;i<dailySpec.length;i++)if(d.tasks[i].n>=dailySpec[i][3])n++;
 return n
}
function dailyChestReady(g=guard){
 if(!g||g.zombie)return false;
 const d=ensureDaily(g);
 reconcileDailyChestClaim(g);
 return dailyDoneCount(g)===dailySpec.length&&!d.chestClaimed
}
function hasDailyAlert(g=guard){return dailyReadyCount(g)>0||dailyChestReady(g)}
function trophyClaimableList(g=guard){
 if(!g||typeof StreetTrophy==='undefined'||!StreetTrophy.list)return [];
 const claimed=new Set(ensureTrophyClaims(g));
 return StreetTrophy.list().filter(a=>a.won&&!claimed.has(a.id))
}
function hasTrophyAlert(g=guard){return trophyClaimableList(g).length>0}
function hasGrowthDot(g=guard){return !g?.zombie&&(hasDailyAlert(g)||hasTrophyAlert(g)||hasChestAlert(g))}
function claimDaily(id){
 const g=guard,u=soloUser();
 if(me||inArena||!g||g.zombie)return false;
 const d=ensureDaily(g),idx=dailySpec.findIndex(x=>x[0]===id);
 if(idx<0)return false;
 const [,label,,target,reward]=dailySpec[idx],row=d.tasks[idx];
 if(row.claimed||row.n<target)return false;
 const hadTea=Object.hasOwn(g,'teaChips'),prevTea=g.teaChips,prevBook=u?.book?.slice();
 const prevBatch=typeof savingBatch!=='undefined'&&savingBatch;
 if(typeof savingBatch!=='undefined')savingBatch=true;
 try{
  if(!spendSolo(-reward,'每日任务 · '+label))return false;
  row.claimed=true;
  if(!persistCareer()){
   if(hadTea)g.teaChips=prevTea;else delete g.teaChips;
   if(u&&prevBook)u.book=prevBook;
   if(g.daily?.tasks?.[idx])g.daily.tasks[idx].claimed=false;
   row.claimed=false;
   toast('存档写入失败，奖励尚未保存，请检查存储空间后重试',4);
   return false
  }
 }finally{
  if(typeof savingBatch!=='undefined')savingBatch=prevBatch
 }
 flashGrowth('★ 已领取每日奖励　+'+reward+' 金币');
 return true
}
function claimDailyChest(){
 return !!openAttendanceChest()
}
function claimTrophy(id){
 const g=guard,u=soloUser();
 if(me||inArena||!g||typeof StreetTrophy==='undefined'||!StreetTrophy.list)return false;
 const a=StreetTrophy.list().find(x=>x.id===id);
 if(!a||!a.won)return false;
 const list=ensureTrophyClaims(g);
 if(list.includes(id))return false;
 const reward=trophyRewardAmount(a);
 const hadTea=Object.hasOwn(g,'teaChips'),prevTea=g.teaChips,prevBook=u?.book?.slice(),prevList=list.slice();
 const prevBatch=typeof savingBatch!=='undefined'&&savingBatch;
 if(typeof savingBatch!=='undefined')savingBatch=true;
 try{
  if(!spendSolo(-reward,'成就奖励 · '+a.title))return false;
  list.push(id);
  syncTitles(g);
  if(!persistCareer()){
   if(hadTea)g.teaChips=prevTea;else delete g.teaChips;
   if(u&&prevBook)u.book=prevBook;
   g.trophyClaimed=prevList;
   const normal=g.rushMode&&typeof reserve!=='undefined'&&reserve?.g||g;
   if(normal!==g)normal.trophyClaimed=prevList;
   toast('存档写入失败，奖励尚未保存，请检查存储空间后重试',4);
   return false
  }
 }finally{
  if(typeof savingBatch!=='undefined')savingBatch=prevBatch
 }
 flashGrowth('★ 已领取成就奖励　+'+reward+' 金币');
 return true
}
function claimAllTrophies(){
 const g=guard,u=soloUser();
 if(me||inArena||!g||typeof StreetTrophy==='undefined'||!StreetTrophy.list)return 0;
 const ready=trophyClaimableList(g);
 if(!ready.length)return 0;
 const total=ready.reduce((sum,a)=>sum+trophyRewardAmount(a),0);
 const list=ensureTrophyClaims(g);
 const hadTea=Object.hasOwn(g,'teaChips'),prevTea=g.teaChips,prevBook=u?.book?.slice(),prevList=list.slice();
 const prevBatch=typeof savingBatch!=='undefined'&&savingBatch;
 if(typeof savingBatch!=='undefined')savingBatch=true;
 try{
  if(!spendSolo(-total,'成就奖励批量领取（'+ready.length+' 项）'))return 0;
  for(const a of ready)if(!list.includes(a.id))list.push(a.id);
  syncTitles(g);
  if(!persistCareer()){
   if(hadTea)g.teaChips=prevTea;else delete g.teaChips;
   if(u&&prevBook)u.book=prevBook;
   g.trophyClaimed=prevList;
   const normal=g.rushMode&&typeof reserve!=='undefined'&&reserve?.g||g;
   if(normal!==g)normal.trophyClaimed=prevList;
   toast('存档写入失败，奖励尚未保存，请检查存储空间后重试',4);
   return 0
  }
 }finally{
  if(typeof savingBatch!=='undefined')savingBatch=prevBatch
 }
 flashGrowth('★ 已补领 '+ready.length+' 项成就奖励　+'+total+' 金币');
 return total
}
function growthHeader(active,u,g){
 const dailyDot=hasDailyAlert(g)?'<i class="tabDot"></i>':'';
 const trophyDot=hasTrophyAlert(g)?'<i class="tabDot"></i>':'';
 const chestDot=hasChestAlert(g)?'<i class="tabDot"></i>':'';
 const z=g.zombie;
 return '<header><button data-back>‹</button>任务'+
  (z?'':'<button data-tab="crime" class="'+(active==='crime'?'gold':'')+'">🎬 剧情</button>')+
  '<button data-tab="story" class="'+(active==='story'?'gold':'')+'">街区成长</button>'+
  '<button data-tab="live" '+(storyState(g).i===(z?siegeChapters:streetChapters).length?'disabled':'')+' class="'+(active==='live'?'gold':'')+'">进行中</button>'+
  (z?'':'<button data-tab="daily" class="'+(active==='daily'?'gold':'')+'">每日'+dailyDot+'</button>')+
  (z?'':'<button data-tab="chests" class="'+(active==='chests'?'gold':'')+'">宝箱'+chestDot+'</button>')+
  '<button data-tab="trophy" class="'+(active==='trophy'?'gold':'')+'">成就'+trophyDot+'</button>'+
  (z?'':'<button data-tab="titles" class="'+(active==='titles'?'gold':'')+'">称号</button>')+
  '<b>金币　'+u.cash.toLocaleString()+'</b></header>'
}
function openDailySheet(pick){
 const g=guard,u=soloUser();
 if(!u||me||inArena||g.zombie)return storyMenu();
 const d=ensureDaily(g),doneN=dailyDoneCount(g),chestReady=dailyChestReady(g);
 const at=clamp(pick??0,0,dailySpec.length-1);
 const [selId,selTitle,selKind,selTarget,selReward,selUnit,selDesc]=dailySpec[at],selRow=d.tasks[at];
 const selDone=selRow.n>=selTarget;
 const rows=dailySpec.map(([id,label,,target,reward,unit],i)=>{
  const r=d.tasks[i],fin=r.n>=target;
  const st=r.claimed?'已领取':fin?'已完成 · 可领取':'进行中　'+floor(r.n)+' / '+target+unit;
  return '<button class="'+(i===at?'chosen ':'')+(r.claimed?'future':'')+'" data-daily="'+i+'"><strong>'+(r.claimed?'✓ ':fin?'● ':'◇ ')+label+'</strong><b>＋'+reward+'</b><small>'+st+'</small></button>'
 }).join('');
 const chestBtn=d.chestClaimed?'<button disabled>全勤箱已开启（'+doneN+'/5）</button>':
  chestReady?'<button class="gold" data-chest>开启全勤箱（保底精良 · ≥'+DAILY_CHEST_REWARD+' 金币）</button>':
  '<button disabled>全勤箱　'+doneN+' / 5（完成后免费开启，保底精良 ≥'+DAILY_CHEST_REWARD+'）</button>';
 openSheet('pause','<section class="storyBoard">'+growthHeader('daily',u,g)+
  '<nav class="dailyMeta"><span>北京时间　'+d.day+'（每日 00:00 重置）</span><span>今日已完成　'+doneN+' / 5</span>'+chestBtn+'</nav>'+
  '<main>'+rows+'</main>'+
  '<aside><strong>'+selTitle+'</strong><small>进度　'+floor(selRow.n)+' / '+selTarget+selUnit+(selRow.claimed?' · 已领取':selDone?' · 可领取':'')+'</small>'+
  '<p>'+selDesc+'</p><b>奖励　＋'+selReward+' 金币</b><small>新档徒手、无购车、无广告均可完成 · 传送不计里程</small>'+
  (selRow.claimed?'<button disabled>今日已领取</button>':
   selDone?'<button class="gold" data-claim-daily="'+selId+'">领取奖励　＋'+selReward+' 金币</button>':
   '<button class="gold" data-go-daily="'+selKind+'">前往'+objectives[selKind][0]+'</button>')+
  '</aside></section>');
 $('sheet').classList.add('storyOpen');
 const root=$('sheet').querySelector('.storyBoard');
 root.onclick=e=>{
  const b=e.target.closest('button');if(!b)return;
  if(handleGrowthNav(b))return;
  if(b.dataset.daily!==undefined)return openDailySheet(+b.dataset.daily);
  if(b.hasAttribute('data-chest')){if(!claimDailyChest())openDailySheet(at);return}
  if(b.dataset.claimDaily){claimDaily(b.dataset.claimDaily);return openDailySheet(at)}
  if(b.dataset.goDaily)return goChapter(b.dataset.goDaily)
 }
}
function openTrophyRewardSheet(){
 const g=guard,u=soloUser();
 if(!u||me||inArena)return;
 const claimed=new Set(ensureTrophyClaims(g));
 const all=typeof StreetTrophy!=='undefined'&&StreetTrophy.list?StreetTrophy.list():[];
 const ready=all.filter(a=>a.won&&!claimed.has(a.id));
 const readyTotal=ready.reduce((s,a)=>s+trophyRewardAmount(a),0);
 const wonN=all.filter(a=>a.won).length;
 const sorted=all.slice().sort((a,b)=>{
  const pa=a.won&&!claimed.has(a.id)?0:a.won?1:2;
  const pb=b.won&&!claimed.has(b.id)?0:b.won?1:2;
  return pa-pb
 });
 const rows=sorted.map(a=>{
  const isClaimed=claimed.has(a.id),reward=trophyRewardAmount(a);
  const hidden=!a.won&&a.g===7;
  const st=isClaimed?'已领取':a.won?'已达成 · 可补领':hidden?'隐藏成就 · 打开图册查看线索':'进行中　'+a.value+' / '+a.maxVal+(a.unit||'');
  return '<button class="'+(a.won&&!isClaimed?'chosen ':isClaimed?'future':'')+'" '+(a.won&&!isClaimed?'data-claim-trophy="'+a.id+'"':'data-open-album')+'><strong>'+(isClaimed?'✓ ':a.won?'● ':'◇ ')+(hidden?'隐藏成就':a.title)+'</strong><b>＋'+reward+'</b><small>'+st+'</small></button>'
 }).join('');
 openSheet('pause','<section class="storyBoard">'+growthHeader('trophy',u,g)+
  '<nav class="dailyMeta"><span>已达成　'+wonN+' / '+all.length+'</span><span>待领取　'+ready.length+' 项（+'+readyTotal+' 金币）</span>'+
  (ready.length?'<button class="gold" data-claim-all>一键补领全部（+'+readyTotal+'）</button>':'<button data-open-album>打开成就图册</button>')+'</nav>'+
  '<main>'+(rows||'<div class="emptyNote">暂无成就记录</div>')+'</main>'+
  '<aside><strong>成就奖励</strong><small>旧档已达成成就可随时补领</small><p>每项普通成就奖励 150 金币，隐藏成就奖励 300 金币。领取后余额与已领标记同步保存，刷新不会重复发放。</p><b>可领取　＋'+readyTotal+' 金币</b><button data-open-album>查看成就图册（F4）</button></aside></section>');
 $('sheet').classList.add('storyOpen');
 const root=$('sheet').querySelector('.storyBoard');
 root.onclick=e=>{
  const b=e.target.closest('button');if(!b)return;
  if(handleGrowthNav(b))return;
  if(b.hasAttribute('data-claim-all')){claimAllTrophies();return openTrophyRewardSheet()}
  if(b.dataset.claimTrophy){claimTrophy(b.dataset.claimTrophy);return openTrophyRewardSheet()}
  if(b.hasAttribute('data-open-album')){if(typeof StreetTrophy!=='undefined')StreetTrophy.open()}
 }
}
function openTitlesSheet(){
 const g=guard,u=soloUser();
 if(!u||me||inArena||g.zombie)return storyMenu();
 const t=syncTitles(g);
 const rows=titleCatalog.map(([id,name,desc])=>{
  const own=t.owned.includes(id),eq=t.equipped===id;
  return '<button class="'+(eq?'chosen ':own?'':'future')+'" '+(own?'data-equip-title="'+id+'"':'disabled')+'><strong>'+(eq?'★ ':own?'◆ ':'◇ ')+name+'</strong><b>'+(eq?'佩戴中':own?'点击佩戴':'未解锁')+'</b><small>'+desc+'</small></button>'
 }).join('');
 openSheet('pause','<section class="storyBoard">'+growthHeader('titles',u,g)+
  '<nav class="dailyMeta"><span>已解锁　'+t.owned.length+' / '+titleCatalog.length+'</span><span>当前佩戴　'+(titleName(t.equipped)||'无')+'</span></nav>'+
  '<main>'+rows+'</main>'+
  '<aside><strong>独立称号</strong><small>旧档已有「街区新人」自动保留</small><p>称号独立于主线进度保存，解锁后可随时切换佩戴。刷新或重开街区后仍保持当前选择，重复达标不会重复发放。</p><b>当前　'+(titleName(t.equipped)||'暂未佩戴')+'</b></aside></section>');
 $('sheet').classList.add('storyOpen');
 const root=$('sheet').querySelector('.storyBoard');
 root.onclick=e=>{
  const b=e.target.closest('button');if(!b)return;
  if(handleGrowthNav(b))return;
  if(b.dataset.equipTitle!==undefined){equipTitle(b.dataset.equipTitle);return openTitlesSheet()}
 }
}
function handleGrowthNav(b){
 if(b.hasAttribute('data-back')){if(typeof clearChestTimer==='function')clearChestTimer();if(guard.zombie)zombieOpenMenu('main');else openMenu();return true}
 const tab=b.dataset.tab;
 if(!tab)return false;
 if(typeof clearChestTimer==='function')clearChestTimer();
 if(tab==='crime')CrimeStory.openBoard();
 else if(tab==='story')storyMenu();
 else if(tab==='live')storyMenu(storyState(guard).i,true);
 else if(tab==='daily')openDailySheet();
 else if(tab==='chests')openChestsSheet();
 else if(tab==='trophy')openTrophyRewardSheet();
 else if(tab==='titles')openTitlesSheet();
 return true
}
