// V3.8.3 Free Loot Chests, Atomic Durable Settlement, Legacy Snapshot Reconciliation,
// Voluntary Coin-Double Hook, and Revive Late-Callback Guard. Uses bounded scalar state.
const CHEST_TIERS={
 common:{name:'普通箱',color:'#7ad0ff',weight:60,minCoins:300,maxCoins:450},
 rare:{name:'精良箱',color:'#c490ff',weight:30,minCoins:500,maxCoins:750},
 epic:{name:'传说箱',color:'#ffca3a',weight:10,minCoins:800,maxCoins:1200}
};
const CHEST_ORDER=['common','rare','epic'];
const CHEST_SOURCES={attendance:'全勤箱',challenge:'挑战箱'};
let chestTimer=null,chestAdPending=null;
function ensureChests(g=guard){
 if(!g)return null;
 let c=g.chests;
 if(!c||typeof c!=='object'){
  c=g.chests={seq:0,unopened:[],active:null,recent:[]}
 }
 if(!Number.isSafeInteger(c.seq)||c.seq<0)c.seq=0;
 if(!Array.isArray(c.unopened))c.unopened=[];
 if(!Array.isArray(c.recent))c.recent=[];
 c.unopened=c.unopened.filter(x=>x&&typeof x.id==='string'&&CHEST_SOURCES[x.source]).slice(-12);
 c.recent=c.recent.filter(x=>x&&typeof x.id==='string'&&CHEST_TIERS[x.tier]).slice(0,12);
 if(c.active&&(!c.active.id||!CHEST_TIERS[c.active.tier]))c.active=null;
 return c
}
function restoreChests(raw){
 if(!raw||typeof raw!=='object')return {seq:0,unopened:[],active:null,recent:[]};
 const seq=Number.isSafeInteger(raw.seq)&&raw.seq>=0?raw.seq:0;
 const unopened=Array.isArray(raw.unopened)?raw.unopened.filter(x=>x&&typeof x.id==='string'&&x.id.length<=64&&CHEST_SOURCES[x.source]).slice(-12).map(x=>({
  id:x.id,source:x.source,minTier:CHEST_TIERS[x.minTier]?x.minTier:'common'
 })):[];
 const recent=Array.isArray(raw.recent)?raw.recent.filter(x=>x&&typeof x.id==='string'&&x.id.length<=64&&CHEST_TIERS[x.tier]).slice(0,12).map(x=>({
  id:x.id,source:CHEST_SOURCES[x.source]?x.source:'challenge',tier:x.tier,
  coins:Number.isSafeInteger(x.coins)&&x.coins>=0?x.coins:0,
  bonusText:typeof x.bonusText==='string'?x.bonusText.slice(0,64):'',
  doubled:!!x.doubled,openedAt:Number.isFinite(x.openedAt)?x.openedAt:0
 })):[];
 let active=null;
 if(raw.active&&typeof raw.active==='object'&&typeof raw.active.id==='string'&&CHEST_TIERS[raw.active.tier]){
  const a=raw.active;
  active={
   id:a.id.slice(0,64),source:CHEST_SOURCES[a.source]?a.source:'challenge',tier:a.tier,
   coins:Number.isSafeInteger(a.coins)&&a.coins>=0?a.coins:0,
   bonusType:typeof a.bonusType==='string'?a.bonusType:'supply',
   bonusText:typeof a.bonusText==='string'?a.bonusText.slice(0,64):'',
   coinsApplied:!!a.coinsApplied,bonusApplied:!!a.bonusApplied,
   doubled:!!a.doubled,revealed:!!a.revealed,
   openedAt:Number.isFinite(a.openedAt)?a.openedAt:0,
   owner:typeof a.owner==='string'?a.owner:''
  }
 }
 return {seq,unopened,active,recent}
}
function clearChestTimer(){
 if(chestTimer){clearTimeout(chestTimer);chestTimer=null}
}
function isChestInstantReveal(rec){
 const lowMotion=typeof matchMedia==='function'&&matchMedia('(prefers-reduced-motion: reduce)').matches;
 const lowDevice=typeof lowQuality!=='undefined'&&lowQuality;
 return !!(rec?.revealed||lowMotion||lowDevice)
}
function hasSettledChest(g,id){
 if(!g||!id)return false;
 const c=g.chests;
 if(!c||typeof c!=='object')return false;
 if(c.active&&c.active.id===id&&(c.active.coinsApplied||c.active.bonusApplied||c.active.revealed))return true;
 return Array.isArray(c.recent)&&c.recent.some(x=>x&&x.id===id)
}
function snapshotRewardState(g){
 const c=ensureChests(g),u=soloUser();
 const normal=g.rushMode&&typeof reserve!=='undefined'&&reserve?.g||g;
 return {
  hasTeaChips:Object.hasOwn(g,'teaChips'),teaChips:g.teaChips,
  maxHP:g.maxHP,hp:g.hp,maxWard:g.maxWard,ward:g.ward,
  nMaxHP:normal.maxHP,nHp:normal.hp,nMaxWard:normal.maxWard,nWard:normal.ward,
  unlocked:g.unlocked?{...g.unlocked}:null,
  gear:g.gear,clip:g.clip,reload:g.reload,buff:g.buff,
  dailyChestClaimed:g.daily?g.daily.chestClaimed:undefined,
  chests:{
   seq:c.seq,
   unopened:c.unopened.map(x=>({...x})),
   active:c.active?{...c.active}:null,
   recent:c.recent.map(x=>({...x}))
  },
  book:u&&Array.isArray(u.book)?u.book.slice():null
 }
}
function restoreRewardState(g,snap){
 const normal=g.rushMode&&typeof reserve!=='undefined'&&reserve?.g||g;
 if(snap.hasTeaChips)g.teaChips=snap.teaChips;else delete g.teaChips;
 g.maxHP=snap.maxHP;g.hp=snap.hp;g.maxWard=snap.maxWard;g.ward=snap.ward;
 if(normal!==g){normal.maxHP=snap.nMaxHP;normal.hp=snap.nHp;normal.maxWard=snap.nMaxWard;normal.ward=snap.nWard}
 if(snap.unlocked&&g.unlocked){
  for(const k of Object.keys(g.unlocked))if(!Object.hasOwn(snap.unlocked,k))delete g.unlocked[k];
  Object.assign(g.unlocked,snap.unlocked)
 }
 g.gear=snap.gear;g.clip=snap.clip;g.reload=snap.reload;g.buff=snap.buff;
 if(g.daily&&snap.dailyChestClaimed!==undefined)g.daily.chestClaimed=snap.dailyChestClaimed;
 g.chests=snap.chests;
 if(normal!==g)normal.chests=g.chests;
 const u=soloUser();
 if(u&&snap.book)u.book=snap.book
}
function hasChestAlert(g=guard){
 if(!g||g.zombie)return false;
 const c=ensureChests(g);
 return !!(c.unopened.length||(c.active&&!c.active.revealed))
}
function rollChestTier(minTier='common'){
 const floorIdx=Math.max(0,CHEST_ORDER.indexOf(minTier));
 const pool=CHEST_ORDER.slice(floorIdx);
 const sum=pool.reduce((s,k)=>s+CHEST_TIERS[k].weight,0);
 let pick=Math.random()*sum;
 for(const k of pool){
  pick-=CHEST_TIERS[k].weight;
  if(pick<=0)return k
 }
 return pool[pool.length-1]
}
function rollChestCoins(tier,source){
 const t=CHEST_TIERS[tier];
 const raw=t.minCoins+Math.floor(Math.random()*(t.maxCoins-t.minCoins+1));
 // Preserve V3.8.1 minimum attendance chest value (>= 500 coins)
 return source==='attendance'?Math.max(500,raw):raw
}
function pickChestBonus(g,tier){
 const ownedKeys=typeof soloGuns==='object'&&g.unlocked?Object.keys(soloGuns).filter(k=>g.unlocked[k]&&!g.leases?.[k]&&k!=='nova'):[];
 if(ownedKeys.length&&(tier==='epic'||Math.random()<.55)){
  const k=ownedKeys[Math.floor(Math.random()*ownedKeys.length)];
  const a=typeof arsenal==='object'?arsenal[k]:null;
  const cur=g.unlocked[k]||0;
  if(a&&cur<a.hi){
   return {bonusType:'upgrade',path:k,rank:cur+1,bonusText:rankName(a,cur+1)+' 强化 +1（Lv.'+(cur+1)+'）'}
  }
  const cashOut=100*Math.max(1,cur);
  return {bonusType:'cashout',extraCoins:cashOut,bonusText:'已满级武器折现 +'+cashOut+' 金币'}
 }
 if(tier==='rare'||tier==='epic'){
  return {bonusType:'vital',bonusText:'生命上限 +12，并恢复生命与护盾'}
 }
 return {bonusType:'supply',bonusText:'恢复生命与护盾补给'}
}
function queueChest(source,minTier='common'){
 const g=guard;
 if(me||inArena||!g||g.zombie||!CHEST_SOURCES[source])return null;
 const c=ensureChests(g);
 if(c.unopened.length>=12)return null;
 const item={id:source+'-'+(++c.seq)+'-'+Date.now().toString(36),source,minTier:CHEST_TIERS[minTier]?minTier:'common'};
 c.unopened.push(item);
 saveSoon();
 return item
}
function applyChestSettlement(g,rec){
 if(!rec.coinsApplied){
  if(rec.coins>0&&!spendSolo(-rec.coins,(CHEST_SOURCES[rec.source]||'宝箱')+' · '+CHEST_TIERS[rec.tier].name))return false;
  rec.coinsApplied=true
 }
 if(!rec.bonusApplied){
  if(rec.bonusType==='upgrade'&&rec.path&&typeof takeGear==='function'){
   // Owned-weapon upgrade; if unowned/trial by the time it settles, takeGear cashes out at 100*rank
   takeGear(g,rec.path,rec.rank||1,false)
  }else if(rec.bonusType==='cashout'&&rec.extraCoins>0){
   spendSolo(-rec.extraCoins,'宝箱装备折现')
  }else if(rec.bonusType==='vital'){
   g.maxHP+=12;
   if(typeof plusLife==='function')plusLife(g,36,'宝箱补给');
   g.ward=g.maxWard
  }else{
   if(typeof plusLife==='function')plusLife(g,g.maxHP,'宝箱补给');
   g.ward=g.maxWard
  }
  rec.bonusApplied=true
 }
 return true
}
function archiveActiveChest(g){
 const c=ensureChests(g),a=c.active;
 if(!a)return;
 c.recent=c.recent.filter(x=>x.id!==a.id);
 c.recent.unshift({
  id:a.id,source:a.source,tier:a.tier,coins:a.coins,
  bonusText:a.bonusText,doubled:!!a.doubled,openedAt:a.openedAt||Date.now()
 });
 if(c.recent.length>12)c.recent.length=12
}
function prepareAndApplyChest(source,minTier='common',forcedId='',beforePersist=null){
 const g=guard;
 if(me||inArena||!g||g.zombie)return null;
 const c=ensureChests(g);
 // Resume existing unrevealed settlement rather than re-rolling!
 if(c.active&&!c.active.revealed){
  if(forcedId&&c.active.id===forcedId&&typeof beforePersist==='function'){
   const snap=snapshotRewardState(g);
   beforePersist();
   if(!persistCareer()){restoreRewardState(g,snap);toast('存档写入失败，请检查存储空间后重试',4);return null}
  }
  return c.active
 }
 // Never re-roll or pay twice if this chest ID is already settled in active or recent records
 if(forcedId&&hasSettledChest(g,forcedId)){
  if(typeof beforePersist==='function'){
   const snap=snapshotRewardState(g);
   beforePersist();
   if(!persistCareer()){restoreRewardState(g,snap);toast('存档写入失败，请检查存储空间后重试',4)}
  }
  return null
 }
 const snap=snapshotRewardState(g);
 const id=forcedId||(source+'-'+(++c.seq)+'-'+Date.now().toString(36));
 const tier=rollChestTier(minTier);
 const coins=rollChestCoins(tier,source);
 const bonus=pickChestBonus(g,tier);
 const rec={
  id,source,tier,coins,
  bonusType:bonus.bonusType,path:bonus.path||'',rank:bonus.rank||0,extraCoins:bonus.extraCoins||0,
  bonusText:bonus.bonusText,
  coinsApplied:false,bonusApplied:false,doubled:false,revealed:isChestInstantReveal(null),
  openedAt:Date.now(),owner:g.profileOwner||''
 };
 // Apply reward, mark claimed/dequeued, archive, and write in ONE atomic persistCareer() call
 const prevBatch=typeof savingBatch!=='undefined'&&savingBatch;
 if(typeof savingBatch!=='undefined')savingBatch=true;
 try{
  c.active=rec;
  if(!applyChestSettlement(g,rec)){
   restoreRewardState(g,snap);
   toast('宝箱结算失败，奖励未变更，请稍后重试',4);
   return null
  }
  archiveActiveChest(g);
  if(typeof beforePersist==='function')beforePersist();
  if(!persistCareer()){
   restoreRewardState(g,snap);
   toast('存档写入失败，奖励尚未保存，请检查存储空间后重试',4);
   return null
  }
 }finally{
  if(typeof savingBatch!=='undefined')savingBatch=prevBatch
 }
 return rec
}
function openQueuedChest(id){
 const g=guard;
 if(me||inArena||!g||g.zombie)return null;
 const c=ensureChests(g);
 if(c.active&&!c.active.revealed)return openChestModal(c.active);
 const idx=c.unopened.findIndex(x=>x.id===id);
 if(idx<0)return null;
 const item=c.unopened[idx];
 if(hasSettledChest(g,item.id)){
  const snap=snapshotRewardState(g);
  c.unopened.splice(idx,1);
  if(!persistCareer()){restoreRewardState(g,snap);toast('存档写入失败，请检查存储空间后重试',4)}
  return null
 }
 const rec=prepareAndApplyChest(item.source,item.minTier,item.id,()=>{
  const i=c.unopened.findIndex(x=>x.id===item.id);
  if(i>=0)c.unopened.splice(i,1)
 });
 if(!rec)return null;
 return openChestModal(rec)
}
function openAttendanceChest(){
 const g=guard;
 if(me||inArena||!g||g.zombie)return null;
 const d=ensureDaily(g);
 const c=ensureChests(g);
 const attId='att-'+d.day;
 // Reconcile any legacy intermediate snapshot where settlement existed without chestClaimed
 if(typeof reconcileDailyChestClaim==='function'&&reconcileDailyChestClaim(g)){
  if(!persistCareer()){toast('存档写入失败，请检查存储空间后重试',4)}
  if(c.active&&c.active.id===attId&&!c.active.revealed)return openChestModal(c.active);
  return null
 }
 if(c.active&&!c.active.revealed)return openChestModal(c.active);
 if(d.chestClaimed||dailyDoneCount(g)<dailySpec.length)return null;
 // Mark claimed & roll settlement durably in the same single persistCareer() write
 const rec=prepareAndApplyChest('attendance','rare',attId,()=>{d.chestClaimed=true});
 if(!rec)return null;
 return openChestModal(rec)
}
function canDoubleChest(rec){
 if(!rec||rec.doubled||!(rec.coins>0))return false;
 const bridge=window.park233Bonus;
 return !!(bridge&&typeof bridge.canDouble==='function'&&bridge.canDouble()===true&&typeof bridge.watchDouble==='function')
}
function claimChestDouble(chestId,done){
 const g=guard;
 if(me||inArena||!g||g.zombie){done?.(false,'不可用');return false}
 const c=ensureChests(g),rec=c.active;
 if(!rec||rec.id!==chestId||rec.doubled||!(rec.coins>0)||chestAdPending){done?.(false,'已领取或不可用');return false}
 if(!canDoubleChest(rec)){done?.(false,'当前环境不支持翻倍激励');return false}
 const ctx={id:chestId,owner:g.profileOwner||'',g,amount:rec.coins,requestId:'double-'+chestId};
 chestAdPending=ctx;
 const finish=(ok)=>{
  if(chestAdPending!==ctx)return;
  chestAdPending=null;
  // Reject late callbacks after account switch or run change
  if(guard!==ctx.g||(guard.profileOwner||'')!==ctx.owner||!guard.chests?.active||guard.chests.active.id!==ctx.id){
   done?.(false,'会话已变更');return
  }
  const target=guard.chests.active;
  if(!ok||target.doubled){done?.(false,'未获得追加奖励，基础收益已保留');return}
  const snap=snapshotRewardState(guard);
  const prevBatch=typeof savingBatch!=='undefined'&&savingBatch;
  if(typeof savingBatch!=='undefined')savingBatch=true;
  try{
   if(!spendSolo(-ctx.amount,'宝箱金币翻倍补差')){done?.(false,'钱包已满');return}
   target.doubled=true;
   archiveActiveChest(guard);
   if(!persistCareer()){
    restoreRewardState(guard,snap);
    toast('存档写入失败，追加奖励未保存，请稍后重试',4);
    done?.(false,'存档写入失败，追加奖励未保存，请稍后重试');
    return
   }
  }finally{
   if(typeof savingBatch!=='undefined')savingBatch=prevBatch
  }
  flashGrowth('★ 翻倍成功　追加 +'+ctx.amount+' 金币');
  done?.(true)
 };
 try{window.park233Bonus.watchDouble(ctx.requestId,ctx.amount,finish)}catch{finish(false)}
 return true
}
function finishChestReveal(rec){
 if(!rec)return false;
 if(rec.revealed)return true;
 rec.revealed=true;
 if(!persistCareer()){
  rec.revealed=false;
  return false
 }
 return true
}
function openChestModal(rec=guard?.chests?.active){
 const g=guard,u=soloUser();
 if(!u||!rec||me||inArena)return null;
 clearChestTimer();
 const instant=isChestInstantReveal(rec);
 if(instant)finishChestReveal(rec);
 const tier=CHEST_TIERS[rec.tier]||CHEST_TIERS.common;
 const srcLabel=CHEST_SOURCES[rec.source]||'宝箱';
 const doubleOk=canDoubleChest(rec);
 const render=(revealed)=>{
  const body=revealed?
   '<div class="chestResult"><span class="chestBadge" style="border-color:'+tier.color+';color:'+tier.color+'">'+tier.name+'</span>'+
   '<h3>'+srcLabel+'已开启</h3>'+
   '<p class="chestCoins">金币　＋'+rec.coins.toLocaleString()+(rec.doubled?' <small>（已追加翻倍 +'+rec.coins.toLocaleString()+'）</small>':'')+'</p>'+
   '<p class="chestBonus">'+rec.bonusText+'</p>'+
   '<small>基础奖励已自动到账并保存，刷新或重进不会重抽或丢失。</small>'+
   (doubleOk&&!rec.doubled?'<button class="gold" data-double>观看激励追加 ＋'+rec.coins.toLocaleString()+' 金币</button>':'')+
   '<button class="'+(doubleOk&&!rec.doubled?'':'gold')+'" data-close-chest>返回宝箱页</button></div>':
   '<div class="chestAnim"><span class="chestBadge chestPulse" style="border-color:'+tier.color+';color:'+tier.color+'">'+srcLabel+'</span>'+
   '<h3>正在开启 '+tier.name+'…</h3>'+
   '<small>结果已提前保存，随时可跳过动画</small>'+
   '<button class="gold" data-skip-chest>跳过动画</button></div>';
  openSheet('pause','<section class="storyBoard">'+growthHeader('chests',u,g)+
   '<nav class="dailyMeta"><span>品质概率：普通 60% / 精良 30% / 传说 10%</span><span>免费保底 · 不强制看广告</span></nav>'+
   '<main class="chestMain">'+body+'</main>'+
   '<aside><strong>'+srcLabel+'说明</strong><small>先保存结果，后播放动画</small><p>基础金币与补给或装备强化直接到账；未购或试用武器按等级 ×100 折现。</p><b>当前金币　'+u.cash.toLocaleString()+'</b></aside></section>');
  $('sheet').classList.add('storyOpen');
  const root=$('sheet').querySelector('.storyBoard');
  root.onclick=e=>{
   const b=e.target.closest('button');if(!b)return;
   if(handleGrowthNav(b))return;
   if(b.hasAttribute('data-skip-chest')){clearChestTimer();finishChestReveal(rec);return render(true)}
   if(b.hasAttribute('data-close-chest')){clearChestTimer();finishChestReveal(rec);return openChestsSheet()}
   if(b.hasAttribute('data-double')){
    b.disabled=true;
    claimChestDouble(rec.id,()=>openChestModal(guard.chests?.active))
   }
  }
 };
 render(instant);
 if(!instant){
  chestTimer=setTimeout(()=>{
   chestTimer=null;
   finishChestReveal(rec);
   if(gate==='pause'&&$('sheet')?.querySelector('.chestAnim'))render(true)
  },750)
 }
 return rec
}
function openChestsSheet(){
 const g=guard,u=soloUser();
 if(!u||me||inArena||g.zombie)return storyMenu();
 const c=ensureChests(g);
 if(c.active&&!c.active.revealed)return openChestModal(c.active);
 const unopenedRows=c.unopened.map(x=>'<button class="chosen" data-open-chest="'+x.id+'"><strong>♛ '+CHEST_SOURCES[x.source]+'（保底 '+CHEST_TIERS[x.minTier].name+'）</strong><b>点击开启</b><small>免费开启 · 结果先保存再播放</small></button>').join('');
 const recentRows=c.recent.map(x=>'<button class="future" disabled><strong>✓ '+CHEST_SOURCES[x.source]+' · '+CHEST_TIERS[x.tier].name+'</strong><b>＋'+x.coins+(x.doubled?'×2':'')+'</b><small>'+x.bonusText+'</small></button>').join('');
 const rows=unopenedRows+recentRows;
 openSheet('pause','<section class="storyBoard">'+growthHeader('chests',u,g)+
  '<nav class="dailyMeta"><span>待开启　'+c.unopened.length+' 个</span><span>已开启记录　'+c.recent.length+' 条</span></nav>'+
  '<main>'+(rows||'<div class="emptyNote">暂无待开启宝箱。完成每日全勤或击败挑战首领即可免费获得。</div>')+'</main>'+
  '<aside><strong>宝箱与奖励</strong><small>普通 60% / 精良 30% / 传说 10%</small><p>全勤箱保底精良及以上（金币 ≥ 500）。挑战首领保留原有寻路与金箱结算，并额外赠送一个免费挑战箱。</p><b>待开启　'+c.unopened.length+' 个</b></aside></section>');
 $('sheet').classList.add('storyOpen');
 const root=$('sheet').querySelector('.storyBoard');
 root.onclick=e=>{
  const b=e.target.closest('button');if(!b)return;
  if(handleGrowthNav(b))return;
  if(b.dataset.openChest)openQueuedChest(b.dataset.openChest)
 }
}
// Reject late revive callbacks after respawn, leaving battle, or switching accounts
const ReviveGuard={
 create(g=guard){return {g,owner:g?.profileOwner||'',used:false,createdAt:Date.now()}},
 canApply(ctx){
  if(!ctx||ctx.used||!ctx.g||guard!==ctx.g)return false;
  if((guard.profileOwner||'')!==ctx.owner)return false;
  if(guard.ended||guard.hp>0)return false;
  ctx.used=true;return true
 }
};
