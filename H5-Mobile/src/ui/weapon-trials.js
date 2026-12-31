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
 g.leases??={};
 let changed=false;
 for(const k of Object.keys(soloGuns)){
   if(g.unlocked[k]&&!g.leases[k]){ads.clear?.('weapon',k);continue}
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
 setInterval(()=>reconcileTrials(guard),1000);
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)reconcileTrials(guard)})
}
function adLockReason(){
 const ads=window.parkRewards;
 if(!ads)return '当前为普通网页包，缺少 233 广告组件（需用 build:platform 打包平台包）';
 if(ads.busy)return '上一条激励视频仍在处理中，请稍候';
 if(ads.status==='loading')return '233 广告组件正在加载，请稍后再试';
 if(ads.status==='unsupported')return '当前测试环境暂不支持激励视频（请在 233 乐园 App 客户端内测）';
 return '激励视频暂不可用，请确认在 233 乐园环境打开'
}
function probeAdSupport(onNotice,onReady,btn){
 const ads=window.parkRewards;
 if(!ads){onNotice?.(adLockReason());return Promise.resolve(false)}
 if(ads.ready){onReady?.();return Promise.resolve(true)}
 if(ads.busy){onNotice?.(adLockReason());return Promise.resolve(false)}
 if(typeof ads.refresh!=='function'){onNotice?.(adLockReason());return Promise.resolve(false)}
 if(btn)btn.setAttribute('aria-busy','true');
 return new Promise(resolve=>{
  ads.refresh(ok=>{
   if(btn?.isConnected)btn.removeAttribute('aria-busy');
   if(ok){onReady?.();resolve(true)}
   else{onNotice?.(adLockReason());resolve(false)}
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
