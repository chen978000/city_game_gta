// Save only bounded scalar progress and purchased inventory. No meshes, ghosts or temporary cars.
let currentCareer=null,queuedSave=false,saveClock=0,lastSave='',saveError=false,savingBatch=false;
function saveWarning(){
 if(!saveError){saveError=true;toast('本机存档不可用，请检查浏览器存储空间',4)}
}
function cityStats(g){
 const data={};
 for(const k of ['level','xp','power','rate','mag','holster','haste','crit','drain','maxHP','maxWard','ward','magnet','novaLevel'])data[k]=g[k];
 return data
}
function persistCareer(){
 const g=guard,api=window.citySaves;
 if(!api||!g||g!==currentCareer||me||inArena||!g.profileOwner||g.badSave)return false;
 if(typeof api.owner==='function'&&g.profileOwner!==api.owner())return false;
 try{
   const normal=g.rushMode&&reserve?.g||g;
   const weapons=Object.fromEntries(Object.entries(g.unlocked).filter(([k])=>Object.hasOwn(soloGuns,k)&&!g.leases?.[k]));
   const json=JSON.stringify({version:1,cash:Mahjong.money(g),ledger:g.mainLedger,garage:g.cityGarage,homes:g.cityHomes,
    iapOwned:g.iapOwned||{},emberPact:!!g.emberPact,
    weapons,kit:g.kit,...(normal.cityStats||cityStats(normal)),
    jingzhou:g.jz||null,
    daily:ensureDaily(g),titles:ensureTitles(g),trophyClaimed:ensureTrophyClaims(g),chests:ensureChests(g),
    ...(typeof Striker!=='undefined'?{striker:Striker.record(g)}:{}),
    police:typeof Police!=='undefined'?Police.snapshot():null,
    achievements:StreetTrophy.snapshot(),preferences:{sensitivity,soundOn,fold:$('quickCity').classList.contains('folded'),look:localLook,boost:soloBoostChoice}});
   if(lastSave!==json){
    if(api.write(g.profileOwner,json)===false){saveWarning();return false}
    lastSave=json;saveError=false
   }
   return !saveError
 }catch{saveWarning();return false}
}
function leaveCareer(){if(typeof Guide!=='undefined')Guide.reset();if(typeof Police!=='undefined')Police.reset(true);persistCareer();currentCareer=lastG=null;CrownWalk.clear()}
function saveSoon(){
 if(queuedSave||savingBatch)return;
 queuedSave=true;queueMicrotask(()=>{queuedSave=false;persistCareer()})
}
function attachCareer(g){
 const api=window.citySaves;
 if(!api||g===currentCareer)return;
 currentCareer=g;lastSave='';saveClock=0;saveError=false;
 if(g.profileOwner)return;
 g.profileOwner=api.owner();
 try{
   const data=api.read(g.profileOwner);
   if(!data){
    g.daily=restoreDaily(null);g.titles=ensureTitles(g);g.trophyClaimed=ensureTrophyClaims(g);g.chests=restoreChests(null);
    $('quickCity').classList.remove('folded');quickStamp='';
   }else{
   if(data.version!==1||!Number.isSafeInteger(data.cash)||data.cash<0||!data.ledger||!Array.isArray(data.homes))throw Error();
   g.teaChips=data.cash;g.mainLedger=data.ledger;g.cityGarage=data.garage||{};g.cityHomes=data.homes;
   g.iapOwned=data.iapOwned&&typeof data.iapOwned==='object'?{...data.iapOwned}:{};
   g.emberPact=!!(data.emberPact||g.iapOwned.mount_dragon);
   for(const [code] of Object.entries(g.iapOwned)){
     const p=typeof IapCatalog!=='undefined'?IapCatalog.byProductCode(code):null;
     if(!p)continue;
     if(p.kind==='vehicle'&&!g.cityGarage[p.id])g.cityGarage[p.id]={hp:100,fuel:100,color:null,revision:0,pendingDelivery:true};
     else if(p.kind==='dispatch'&&p.id==='dragon')g.emberPact=true;
     else if(p.kind==='weapon'&&!g.unlocked[p.id])g.unlocked[p.id]=p.id==='nova'?1:arsenal[p.id].lo
   }
   g.daily=restoreDaily(data.daily);
   g.titles=data.titles&&typeof data.titles==='object'?{owned:Array.isArray(data.titles.owned)?data.titles.owned:[],equipped:typeof data.titles.equipped==='string'?data.titles.equipped:''}:{owned:[],equipped:''};
   g.trophyClaimed=Array.isArray(data.trophyClaimed)?data.trophyClaimed.filter(x=>typeof x==='string'):[];
   ensureTrophyClaims(g);
   g.chests=restoreChests(data.chests);
   if(typeof Jingzhou!=='undefined'){
    const life=Jingzhou.restore(g,data.jingzhou)||Jingzhou.ensure(g);
    if(!data.jingzhou){
     life.fame=Math.min(60,new Set(g.titles.owned).size*8);
     if(g.mainLedger?.city?.i>=10)Object.assign(life,{settled:true,intro:1})
    }
   }
   if(typeof Striker!=='undefined')g.striker=Striker.restore(data.striker);
   if(typeof Police!=='undefined')Police.restore(data.police);
   const normal=g.rushMode&&reserve?.g||g;
   for(const k of Object.keys(cityStats(normal))){
     if(Number.isFinite(data[k]))(normal.cityStats||normal)[k]=data[k]
   }
   normal.hp=normal.maxHP;
   if(data.kit?.items&&data.kit.wear)g.kit=normal.kit=data.kit;
   for(const [k,n] of Object.entries(data.weapons||{})){
     if(Object.hasOwn(soloGuns,k)&&Number.isInteger(n)&&n>0)g.unlocked[k]=k==='nova'?1:clamp(n,arsenal[k].lo,arsenal[k].hi)
   }
   Object.assign(normal,{mainLedger:g.mainLedger,cityGarage:g.cityGarage,cityHomes:g.cityHomes,iapOwned:g.iapOwned,emberPact:g.emberPact,teaChips:g.teaChips,profileOwner:g.profileOwner,unlocked:g.unlocked,daily:g.daily,titles:g.titles,trophyClaimed:g.trophyClaimed,chests:g.chests,...(g.striker?{striker:g.striker}:{})});
   const healed=typeof reconcileDailyChestClaim==='function'&&reconcileDailyChestClaim(g);
   const p=data.preferences||{};
   if(Number.isFinite(p.sensitivity))sensitivity=clamp(p.sensitivity,.4,2.1);
   if(typeof p.soundOn==='boolean')soundOn=p.soundOn;
   if(p.look&&WardrobeB.valid(p.look))localLook=p.look;
   if(typeof p.boost==='boolean')soloBoostChoice=p.boost;
   $('quickCity').classList.toggle('folded',!!p.fold);quickStamp='';
   StreetTrophy.restore(data.achievements||[]);syncTitles(g);Pack.refresh(g);
   if(healed)saveSoon()
   }
 }catch{g.badSave=true;saveWarning();return}
 // A first purchase can precede the first career save. Order recovery is
 // independent of validating the save and must never mark it as corrupt.
 recoverPurchases(g)
}
function recoverPurchases(g){
 if(!g||g!==guard||g!==currentCareer||g.badSave||me||inArena||g.rushMode)return;
 try{
   if(IapCatalog.reconcilePending(g)){Pack.refresh(g);syncUI()}
 }catch{saveWarning()}
}
function careerTick(g,dt){
 if(g!==currentCareer)attachCareer(g);
 ensureDaily(g);
 storyTravel(g,dt);
 if((saveClock-=dt)>0)return;
 saveClock=4;
 syncTitles(g);
 if(window.citySaves&&g.profileOwner!==window.citySaves.owner()){
   persistCareer();showHome();return
 }
 persistCareer()
}
window.addEventListener('pagehide',persistCareer);
document.addEventListener('visibilitychange',()=>{if(document.hidden)persistCareer();else if(guard&&guard===currentCareer){ensureDaily(guard);syncTitles(guard);recoverPurchases(guard)}});
window.addEventListener('park233-account',()=>{
 const g=guard;
 if(g&&g===currentCareer&&!g.badSave&&!me&&!inArena&&!g.rushMode&&!g.awaitStart&&window.citySaves&&g.profileOwner!==window.citySaves.owner()){
   persistCareer();
   if(typeof showHome==='function'){showHome();if(typeof toast==='function')toast('233 账号已切换，请继续进入街区',2.8);return}
 }
 if(g&&g===currentCareer)recoverPurchases(g);
 if(typeof syncUI==='function')syncUI()
});
window.addEventListener('park233-rewards',()=>{if(typeof syncUI==='function')syncUI()});
window.addEventListener('park233-iap',()=>{if(guard)syncUI()});
