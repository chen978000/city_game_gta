const weaponCell=k=>k==='nova'?'slot-2':'path-'+k;
const weaponLabel=k=>k==='nova'?nova.name:arsenal[k].names[0];
const weaponReady=(g,k)=>!!g.unlocked[k]&&(!g.leases?.[k]||g.leases[k]>Date.now());
function holdWeapon(g,k){
 if(!weaponReady(g,k))return;
 AutoEquip.cancel();delete g.pendingGain;
 if(k==='nova'){g.slot=2;tool=0}else if(g.path!==k)equip(k);
 else{g.slot=0;tool=0;g.gear=gearStats(k,g.level)}
}
function reconcileTrials(g){
 const ads=window.parkRewards;
 if(!ads||!g?.kit||Online.active||Online.arena||g.awaitStart||g.ended)return;
 if(g.profileOwner&&window.citySaves&&g.profileOwner!==window.citySaves.owner())return;
 g.leases??={};
 let changed=false;
 for(const k of Object.keys(soloGuns)){
   if(g.unlocked[k]&&!g.leases[k]){if(ads.until('weapon',k))ads.clear?.('weapon',k);continue}
   const end=ads.until('weapon',k);
   if(end===g.leases[k]||!end&&!g.leases[k])continue;
   if(end){
     if(!Pack.canGain(g,weaponCell(k),false))continue;
     g.leases[k]=end;g.unlocked[k]=k==='nova'?1:arsenal[k].lo
   }else{
     delete g.leases[k];delete g.unlocked[k];
     if(g.pendingGain===weaponCell(k))delete g.pendingGain;
     if(k==='nova'?g.slot===2:g.slot===0&&g.path===k)startFists(g)
   }
   changed=true
 }
 if(changed){g.packOrder++;Pack.refresh(g);syncUI()}
}
if(window.parkRewards){
 function refreshTrials(){
  reconcileTrials(guard);
  if(!gate||$('sheet').hidden)return;
  const now=Date.now();
  for(const el of $('sheet').querySelectorAll('[data-trial-until]')){
   const seconds=ceil((Number(el.dataset.trialUntil)-now)/1000);
   if(seconds<=0){
    window.dispatchEvent(new Event('park233-rewards'));
    break
   }
   if(el.textContent!==String(seconds))el.textContent=String(seconds)
  }
 }
 setInterval(refreshTrials,1000);
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)refreshTrials()})
}
function trialTime(end){
 return '<span data-trial-until="'+end+'">'+max(1,ceil((end-Date.now())/1000))+'</span> 秒'
}
function adRetryLabel(){
 const ads=window.parkRewards;
 return !ads?'需 233 平台版':ads.status==='loading'?'广告连接中':'重新检测广告'
}
function adLockReason(){
 const ads=window.parkRewards;
 if(!ads)return '当前为网页版，请在 233 乐园内打开平台版';
 if(ads.busy)return '上一条激励视频仍在处理中，请稍候';
 if(ads.status==='loading')return '233 广告组件正在加载，请稍后再试';
 if(ads.status==='unsupported')return '暂时没有可用的激励视频，可稍后重新检测';
 return '广告加载失败，请检查网络后重试'
}
function probeAdSupport(onNotice,onReady,btn){
 const ads=window.parkRewards;
 if(!ads){onNotice?.(adLockReason());return Promise.resolve(false)}
 if(ads.ready){onReady?.();return Promise.resolve(true)}
 if(btn?.getAttribute('aria-busy')==='true')return Promise.resolve(false);
 if(ads.busy){onNotice?.(adLockReason());return Promise.resolve(false)}
 if(typeof ads.refresh!=='function'){onNotice?.(adLockReason());return Promise.resolve(false)}
 if(btn)btn.setAttribute('aria-busy','true');
 return new Promise(resolve=>{
  ads.refresh(ok=>{
   if(btn?.isConnected)btn.removeAttribute('aria-busy');
   if(ok){if(!btn||btn.isConnected)onReady?.();resolve(true)}
   else{if(!btn||btn.isConnected)onNotice?.(adLockReason());resolve(false)}
  })
 })
}
function tryWeapon(g,k,b,redraw){
 const ads=window.parkRewards;
 if(!ads?.ready||ads.busy||!Object.hasOwn(soloGuns,k)||g.unlocked[k])return;
 if(!Pack.canGain(g,weaponCell(k),false))return Online.notice('请先腾出背包空间');
 b.disabled=true;b.textContent='视频播放中…';
 ads.play('weapon',k,(ok,msg)=>{
   if(guard!==g||Online.active)return;
   if(ok){reconcileTrials(g);holdWeapon(g,k);syncUI()}
   if(b.isConnected)redraw(msg);
   Online.notice(msg)
 })
}
