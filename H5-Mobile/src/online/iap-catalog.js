// Single-source 33-item single-player IAP catalog (20 sellable vehicles, 3 dispatch perks, 10 sellable weapons).
// Keep bag car-15/16/17 (boat/heli/jet) strictly separate from mall style 15/16 (bike/scooter).
const IapCatalog=(()=>{
 const SPORT_STYLES=[2,5,6,28,29];
 const VEHICLES=[
  {id:15,productCode:'car_15',name:'保时捷 Bike RS',coins:699,yuan:1,fen:100,sport:false},
  {id:16,productCode:'car_16',name:'宝马 CE 04',coins:2999,yuan:1,fen:100,sport:false},
  {id:35,productCode:'car_35',name:'奔驰 V 级',coins:48800,yuan:2,fen:200,sport:false},
  {id:28,productCode:'car_28',name:'保时捷 Taycan',coins:219900,yuan:6,fen:600,sport:true},
  {id:27,productCode:'car_27',name:'宝马 i4',coins:235500,yuan:3,fen:300,sport:false},
  {id:20,productCode:'car_20',name:'杜卡迪 Panigale V4',coins:256800,yuan:3,fen:300,sport:false},
  {id:21,productCode:'car_21',name:'哈雷戴维森 Fat Boy',coins:310800,yuan:4,fen:400,sport:false},
  {id:0,productCode:'car_0',name:'奥迪 RS 6 Avant',coins:399600,yuan:4,fen:400,sport:false},
  {id:3,productCode:'car_3',name:'福特 F-150 猛禽',coins:450000,yuan:4,fen:400,sport:false},
  {id:4,productCode:'car_4',name:'路虎卫士 110',coins:499900,yuan:4,fen:400,sport:false},
  {id:30,productCode:'car_30',name:'沃尔沃 EM90',coins:529800,yuan:5,fen:500,sport:false},
  {id:24,productCode:'car_24',name:'奔驰 S 级',coins:962600,yuan:5,fen:500,sport:false},
  {id:26,productCode:'car_26',name:'仰望 U8',coins:1098000,yuan:5,fen:500,sport:false},
  {id:2,productCode:'car_2',name:'保时捷 911 Turbo S',coins:1493000,yuan:6,fen:600,sport:true},
  {id:7,productCode:'car_7',name:'宾利添越',coins:2438000,yuan:7,fen:700,sport:false},
  {id:29,productCode:'car_29',name:'法拉利 F8 Tributo',coins:2988000,yuan:6,fen:600,sport:true},
  {id:5,productCode:'car_5',name:'兰博基尼 Aventador',coins:6739673,yuan:6,fen:600,sport:true},
  {id:25,productCode:'car_25',name:'劳斯莱斯幻影',coins:9860000,yuan:8,fen:800,sport:false},
  {id:11,productCode:'car_11',name:'Ripsaw EV2',coins:18000000,yuan:8,fen:800,sport:false},
  {id:6,productCode:'car_6',name:'布加迪 Veyron',coins:25000000,yuan:6,fen:600,sport:true}
 ];
 const DISPATCH=[
  {id:'rig-2',productCode:'air_heli',name:'阿帕奇 · 巡风',yuan:8,fen:800,desc:'可重复调度直升机，支持悬停'},
  {id:'rig-3',productCode:'air_jet',name:'隼翼战斗机',yuan:18,fen:1800,desc:'可重复调度战斗机，支持起飞巡航'},
  {id:'dragon',productCode:'mount_dragon',name:'烬羽 · 天龙',yuan:28,fen:2800,desc:'在支持的单人街区反复召唤、骑乘、起飞和喷火'}
 ];
 const WEAPONS=[
  {id:'pulse',productCode:null,name:'微光手枪',coins:300,yuan:0,fen:0,iap:null},
  {id:'rapid',productCode:null,name:'蜂鸣冲锋枪',coins:4800,yuan:0,fen:0,iap:null},
  {id:'fan',productCode:'gun_fan',name:'火种散射器',coins:12800,yuan:1,fen:100,iap:1},
  {id:'bolt',productCode:'gun_bolt',name:'轻羽弩',coins:25800,yuan:1,fen:100,iap:1},
  {id:'storm',productCode:'gun_storm',name:'风暴突击步枪',coins:48800,yuan:2,fen:200,iap:2},
  {id:'rail',productCode:'gun_rail',name:'棱镜激光枪',coins:98800,yuan:3,fen:300,iap:3},
  {id:'arc',productCode:'gun_arc',name:'电弧线圈',coins:168000,yuan:3,fen:300,iap:3},
  {id:'glaze',productCode:'gun_glaze',name:'薄霜投射器',coins:219900,yuan:4,fen:400,iap:4},
  {id:'shell',productCode:'gun_shell',name:'星落迫击炮',coins:399600,yuan:5,fen:500,iap:5},
  {id:'rift',productCode:'gun_rift',name:'奇点发生器',coins:529800,yuan:6,fen:600,iap:6},
  {id:'orbit',productCode:'gun_orbit',name:'双子引星仪',coins:962600,yuan:7,fen:700,iap:7},
  {id:'nova',productCode:'gun_nova',name:'裂隙重炮',coins:1493000,yuan:8,fen:800,iap:8}
 ];
 const carById=new Map(VEHICLES.map(v=>[v.id,{...v,kind:'vehicle'}]));
 const dispatchById=new Map(DISPATCH.map(d=>[d.id,{...d,kind:'dispatch'}]));
 const weaponById=new Map(WEAPONS.map(w=>[w.id,{...w,kind:'weapon'}]));
 const byCode=new Map();
 for(const v of carById.values())byCode.set(v.productCode,v);
 for(const d of dispatchById.values())byCode.set(d.productCode,d);
 for(const w of weaponById.values())if(w.productCode)byCode.set(w.productCode,w);
 const inFlight=new Set(),coinLocks=new Set(),pendingOrders=[];
 function allProducts(){return [...byCode.values()]}
 function byProductCode(code){return byCode.get(String(code||''))||null}
 function vehicle(style){return carById.get(Number(style))||null}
 function dispatch(id){return dispatchById.get(String(id))||null}
 function weapon(id){return weaponById.get(String(id))||null}
 function carName(style,fallback=''){return carById.get(Number(style))?.name||fallback}
 function weaponCoinPrice(id,fallback=0){return weaponById.get(String(id))?.coins??fallback}
 function isSportStyle(style){return SPORT_STYLES.includes(Number(style))}
 function lookup(kind,id){
  if(kind==='vehicle'||kind==='car')return vehicle(id);
  if(kind==='dispatch')return dispatch(id);
  if(kind==='weapon'||kind==='gun')return weapon(id);
  return byProductCode(id)
 }
 function isRmbSellable(kind,id){
  const p=lookup(kind,id);
  return !!(p&&p.productCode&&p.yuan>0&&p.fen>0)
 }
 function activeAccount(){
  if(typeof window==='undefined')return null;
  const ds=window.park233;
  const dsAcct=ds?(typeof ds.getAccount==='function'?ds.getAccount():ds.account):null;
  const iapAcct=typeof window.parkIap?.getAccount==='function'?window.parkIap.getAccount():null;
  if(dsAcct&&dsAcct.uid!=null&&dsAcct.signedIn!==false){
   if(iapAcct&&iapAcct.uid!=null&&String(iapAcct.uid)!==String(dsAcct.uid))return null;
   return dsAcct
  }
  if(iapAcct&&iapAcct.uid!=null)return iapAcct;
  const c=typeof window.parkCareer?.account==='function'?window.parkCareer.account():null;
  return c&&c.uid!=null?c:null
 }
 function activePayFn(){
  if(typeof window==='undefined')return null;
  if(window.parkIap){
   if(window.parkIap.ready===true&&typeof window.parkIap.pay==='function')return window.parkIap.pay.bind(window.parkIap);
   return null
  }
  if(typeof window.park233?.pay==='function')return window.park233.pay.bind(window.park233);
  return null
 }
 function resolveSession(g){
  if(typeof window==='undefined')return {ok:false,reason:'disabled'};
  const ds=window.park233;
  const dsAcct=ds?(typeof ds.getAccount==='function'?ds.getAccount():ds.account):null;
  const iapAcct=typeof window.parkIap?.getAccount==='function'?window.parkIap.getAccount():null;
  const hasDs=!!(dsAcct&&dsAcct.uid!=null&&dsAcct.signedIn!==false);
  const hasIap=!!(iapAcct&&iapAcct.uid!=null);
  if(ds&&!hasDs&&!hasIap)return {ok:false,reason:'not_logged_in'};
  if(hasDs&&hasIap&&String(dsAcct.uid)!==String(iapAcct.uid))return {ok:false,reason:'account_mismatch'};
  const uid=hasDs?String(dsAcct.uid):hasIap?String(iapAcct.uid):(typeof window.parkCareer?.account==='function'&&window.parkCareer.account()?.uid!=null?String(window.parkCareer.account().uid):'');
  if(!uid)return {ok:false,reason:'not_logged_in'};
  const owner='user:'+uid;
  const saveOwner=typeof window.citySaves?.owner==='function'?window.citySaves.owner():null;
  if(saveOwner&&saveOwner!==owner)return {ok:false,reason:'account_mismatch'};
  if(g?.profileOwner&&g.profileOwner!==owner)return {ok:false,reason:'account_mismatch'};
  return {ok:true,uid,owner}
 }
 function rmbEnabled(){
  const g=typeof guard!=='undefined'?guard:null;
  return !!(activePayFn()&&resolveSession(g).ok)
 }
 const memOrders=new Map();
 function currentOwnerKey(owner){
  if(owner)return String(owner);
  const s=resolveSession(typeof guard!=='undefined'?guard:null);
  if(s.ok)return s.owner;
  if(typeof window!=='undefined'&&typeof window.citySaves?.owner==='function')return window.citySaves.owner();
  return 'guest'
 }
 function loadOrders(owner){
  const key=currentOwnerKey(owner);
  if(typeof window!=='undefined'&&typeof window.citySaves?.readOrders==='function'){
   const list=window.citySaves.readOrders(key);
   if(Array.isArray(list)){memOrders.set(key,list.slice());return list.slice()}
  }
  return (memOrders.get(key)||[]).slice()
 }
 function saveOrders(owner,list){
  const key=currentOwnerKey(owner);
  const clean=Array.isArray(list)?list:[];
  if(typeof window!=='undefined'&&typeof window.citySaves?.writeOrders==='function'){
   if(!window.citySaves.writeOrders(key,clean))return false
  }
  memOrders.set(key,clean.slice());
  return true
 }
 function upsertOrder(owner,rec){
  const list=loadOrders(owner).filter(o=>o.cpOrderId!==rec.cpOrderId);
  list.push(rec);
  return saveOrders(owner,list)
 }
 function removeOrder(owner,cpOrderId){
  const list=loadOrders(owner).filter(o=>o.cpOrderId!==cpOrderId);
  return saveOrders(owner,list)
 }
 function findUnresolved(productCode,owner){
  return loadOrders(owner).find(o=>o.productCode===productCode&&(o.state==='pending'||o.state==='unknown'||o.state==='persist_failed'))||null
 }
 function orderState(code,owner){
  if(inFlight.has(code))return 'inflight';
  const rec=findUnresolved(code,owner);
  return rec?rec.state:null
 }
 function makeOrderId(){
  let hex='';
  try{
   const arr=new Uint8Array(4);
   crypto.getRandomValues(arr);
   for(const b of arr)hex+=b.toString(16).padStart(2,'0')
  }catch{hex=Math.floor(Math.random()*0xffffffff).toString(16).padStart(8,'0')}
  return 'p233_'+Date.now()+'_'+hex
 }
 function isPending(code,owner){
  return inFlight.has(code)||coinLocks.has(code)||!!findUnresolved(code,owner)
 }
 function lockCoin(kind,id){
  const p=lookup(kind,id),code=p?.productCode;
  if(!code)return true;
  if(isPending(code))return false;
  coinLocks.add(code);
  return true
 }
 function unlockCoin(kind,id){
  const p=lookup(kind,id);
  if(p?.productCode)coinLocks.delete(p.productCode)
 }
 function hasPermanent(g,kind,id){
  if(!g)return false;
  if(kind==='vehicle'||kind==='car'){
   const style=Number(id);
   return !!(g.cityGarage?.[style]||g.iapOwned?.['car_'+style])
  }
  if(kind==='dispatch'){
   const key=String(id),p=dispatchById.get(key);
   if(key==='dragon')return !!(g.emberPact||g.iapOwned?.mount_dragon);
   return !!(p&&g.iapOwned?.[p.productCode]||g.cityGarage?.[key])
  }
  if(kind==='weapon'||kind==='gun'){
   const key=String(id);
   return !!(g.unlocked?.[key]&&!g.leases?.[key])
  }
  return false
 }
 function isOwned(g,productCode){
  const p=byProductCode(productCode);
  return p?hasPermanent(g,p.kind,p.id):false
 }
 function applyEntitlement(g,p){
  const prev={
   iapOwned:g.iapOwned?{...g.iapOwned}:undefined,
   garageHad:g.cityGarage?Object.prototype.hasOwnProperty.call(g.cityGarage,p.id):false,
   garageVal:g.cityGarage?.[p.id],
   unlockedVal:g.unlocked?.[p.id],
   leaseVal:g.leases?.[p.id],
   emberPact:g.emberPact
  };
  g.iapOwned??={};
  const already=hasPermanent(g,p.kind,p.id);
  let newlyGranted=false;
  if(!already){
   g.iapOwned[p.productCode]=Date.now();
   newlyGranted=true
  }
  if(p.kind==='vehicle'){
   g.cityGarage??={};
   if(!g.cityGarage[p.id])g.cityGarage[p.id]={hp:100,fuel:100,color:null,revision:0,pendingDelivery:true};
   if(g.leases)delete g.leases['car-'+p.id]
  }else if(p.kind==='dispatch'){
   if(p.id==='dragon')g.emberPact=true
  }else if(p.kind==='weapon'){
   g.unlocked??={};
   if(g.leases)delete g.leases[p.id];
   if(!g.unlocked[p.id]){
    if(p.id==='nova')g.unlocked.nova=1;
    else if(typeof arsenal!=='undefined'&&arsenal[p.id])g.unlocked[p.id]=arsenal[p.id].lo;
    else g.unlocked[p.id]=1
   }else if(p.id!=='nova'&&typeof arsenal!=='undefined'&&arsenal[p.id]&&g.unlocked[p.id]<arsenal[p.id].lo){
    g.unlocked[p.id]=arsenal[p.id].lo
   }
  }
  const rollback=()=>{
   if(prev.iapOwned===undefined)delete g.iapOwned;else g.iapOwned=prev.iapOwned;
   if(p.kind==='vehicle'&&g.cityGarage){
    if(prev.garageHad)g.cityGarage[p.id]=prev.garageVal;else delete g.cityGarage[p.id]
   }else if(p.kind==='dispatch'&&p.id==='dragon'){
    g.emberPact=prev.emberPact
   }else if(p.kind==='weapon'){
    if(prev.unlockedVal===undefined)delete g.unlocked[p.id];else g.unlocked[p.id]=prev.unlockedVal;
    if(prev.leaseVal!==undefined){g.leases??={};g.leases[p.id]=prev.leaseVal}
   }
  };
  return {newlyGranted,rollback}
 }
 function realPersist(){
  if(typeof Online!=='undefined'&&typeof Online.persistCareer==='function')return Online.persistCareer();
  if(typeof persistCareer==='function')return persistCareer();
  return false
 }
 function realStory(ev){
  if(typeof Online!=='undefined'&&typeof Online.storyEvent==='function')Online.storyEvent(ev);
  else if(typeof storyEvent==='function')storyEvent(ev)
 }
 function clearItemTrial(k,i){
  if(k==='weapon'){
   window.parkRewards?.clear?.('weapon',i);
   return
  }
  window.parkRewards?.clear?.('vehicle',i);
  if(k==='dispatch'){
   if(typeof clearDispatchTrial==='function')clearDispatchTrial(i);
   return
  }
  if(typeof clearDispatchTrial==='function')clearDispatchTrial(i);
  if(typeof MotorNet!=='undefined'&&typeof MotorNet.promoteDemo==='function'&&Number.isFinite(Number(i)))MotorNet.promoteDemo(Number(i))
 }
 // Only called after verified digital code 0 / server receipt confirmation.
 function recordVerifiedPurchase(opts){
  const {g,productCode,expectedOwner,currentOwner,persist,onStory,clearTrial,orderId=''}=opts||{};
  const p=byProductCode(productCode);
  if(!g||!p)return {ok:false,reason:'invalid_product',msg:'商品不存在或已下架'};
  if(expectedOwner&&currentOwner&&expectedOwner!==currentOwner){
   pendingOrders.push({productCode,expectedOwner,orderId,at:Date.now()});
   upsertOrder(expectedOwner,{cpOrderId:orderId||makeOrderId(),productCode,owner:expectedOwner,state:'persist_failed',at:Date.now()});
   return {ok:false,reason:'account_mismatch',msg:'账号已切换，订单已保留待原账号核验'}
  }
  if(hasPermanent(g,p.kind,p.id))return {ok:true,alreadyOwned:true,product:p,msg:'已永久拥有，未重复发放'};
  const {newlyGranted,rollback}=applyEntitlement(g,p);
  let saved=false;
  if(typeof persist==='function'){
   try{saved=persist(g)===true}catch{saved=false}
  }
  if(!saved){
   rollback();
   const ownerKey=expectedOwner||currentOwner||'';
   pendingOrders.push({productCode,expectedOwner:ownerKey,orderId,at:Date.now()});
   if(ownerKey)upsertOrder(ownerKey,{cpOrderId:orderId||makeOrderId(),productCode,owner:ownerKey,state:'persist_failed',at:Date.now()});
   return {ok:false,reason:'persist_failed',msg:'权益写入失败，已保留订单记录，请勿重复支付'}
  }
  if(newlyGranted){
   if(typeof clearTrial==='function')clearTrial(p.kind,p.id);
   if(typeof onStory==='function'){
    if(p.kind==='vehicle')onStory('car');
    else if(p.kind==='weapon')onStory('gun')
   }
  }
  const bagFullNote=p.kind==='weapon'&&typeof Pack!=='undefined'&&typeof weaponCell==='function'&&!Pack.canGain(g,weaponCell(p.id),false);
  return {ok:true,newlyGranted,product:p,bagFull:bagFullNote,msg:bagFullNote?'购买成功，权益已保存；背包已满，腾空后即可领取/装备':'购买成功，已永久解锁'}
 }
 function reconcilePending(g){
  if(!g||!g.profileOwner)return false;
  const session=resolveSession(g);
  if(!session.ok||session.owner!==g.profileOwner)return false;
  const list=loadOrders(g.profileOwner);
  let changed=false;
  for(const rec of list){
   if(rec.owner!==g.profileOwner||rec.state!=='persist_failed')continue;
   const r=recordVerifiedPurchase({
    g,
    productCode:rec.productCode,
    expectedOwner:rec.owner,
    currentOwner:g.profileOwner,
    orderId:rec.cpOrderId,
    clearTrial:clearItemTrial,
    onStory:realStory,
    persist:realPersist
   });
   if(r.ok){removeOrder(g.profileOwner,rec.cpOrderId);changed=true}
  }
  return changed
 }
 function buyRmb(kind,id,onDone){
  const p=lookup(kind,id);
  if(!p||!p.productCode||p.yuan<=0)return {ok:false,reason:'blocked',msg:'该物品仅限金币购买或试用'};
  const payFn=activePayFn();
  const g=typeof guard!=='undefined'?guard:null;
  const session=resolveSession(g);
  if(!payFn||!session.ok)return {ok:false,reason:session.ok?'disabled':session.reason,msg:session.reason==='account_mismatch'?'账号状态已变更，请重新登录核对':'请在 233 乐园登录后使用人民币购买'};
  if(!g)return {ok:false,reason:'no_session',msg:'请先进入单人街区'};
  if(hasPermanent(g,p.kind,p.id))return {ok:true,alreadyOwned:true,product:p,msg:'已永久拥有'};
  if(p.kind==='weapon'&&!g.unlocked?.[p.id]&&typeof Pack!=='undefined'&&typeof Pack.canGain==='function'){
   const cell=typeof weaponCell==='function'?weaponCell(p.id):(p.id==='nova'?'slot-2':'path-'+p.id);
   if(!Pack.canGain(g,cell,false))return {ok:false,reason:'bag_full',msg:'背包已满，请先腾出空位后再购买'}
  }
  const unresolved=findUnresolved(p.productCode,session.owner);
  if(inFlight.has(p.productCode)||coinLocks.has(p.productCode)||unresolved){
   return {ok:false,reason:'pending',msg:unresolved?'该商品有待核验订单，请勿重复支付':'该商品正在处理中，请勿重复提交'}
  }
  const cpOrderId=makeOrderId();
  if(!upsertOrder(session.owner,{cpOrderId,productCode:p.productCode,owner:session.owner,state:'pending',at:Date.now()})){
   return {ok:false,reason:'persist_failed',msg:'订单状态无法保存，已取消唤起支付'}
  }
  const expectedG=g,expectedOwner=session.owner,expectedUid=session.uid;
  inFlight.add(p.productCode);
  let settled=false;
  const timer=setTimeout(()=>{
   if(settled)return;
   upsertOrder(expectedOwner,{cpOrderId,productCode:p.productCode,owner:expectedOwner,state:'unknown',at:Date.now()});
   finish({ok:false,reason:'timeout',msg:'支付响应超时，订单已记录待核验，请勿重复支付'},false)
  },60000);
  const finish=(res,notify=true)=>{
   if(settled)return;
   settled=true;
   clearTimeout(timer);
   inFlight.delete(p.productCode);
   const sameCtx=(typeof guard==='undefined'||guard===expectedG);
   if(notify&&sameCtx&&typeof toast==='function'&&res?.msg)toast(res.msg,2.6);
   if(sameCtx&&typeof syncUI==='function')syncUI();
   onDone?.(res)
  };
  try{
   Promise.resolve(payFn({
    cpOrderId,
    productCode:p.productCode,
    productName:p.name,
    price:p.fen,
    amount:p.fen,
    cpExtra:('solo:'+expectedUid).slice(0,128),
    currency:'CNY',
    expectedUid,
    uid:expectedUid
   })).then(resp=>{
    if(settled)return;
    const code=typeof resp==='number'?resp:resp?.code;
    const orderId=resp?.orderId||resp?.order_id||cpOrderId;
    const nowSession=resolveSession(typeof guard!=='undefined'?guard:null);
    const sameGuard=(typeof guard==='undefined'||guard===expectedG);
    const sameOwner=sameGuard&&nowSession.ok&&nowSession.owner===expectedOwner&&nowSession.uid===expectedUid;
    if(!sameOwner){
     if(orderId!==cpOrderId)removeOrder(expectedOwner,cpOrderId);
     upsertOrder(expectedOwner,{cpOrderId:orderId,productCode:p.productCode,owner:expectedOwner,state:code===0?'persist_failed':'unknown',at:Date.now()});
     finish({ok:false,reason:'account_mismatch',msg:'账号已切换，订单已保留待原账号核验'},false);
     return
    }
    if(typeof code!=='number'){
     if(orderId!==cpOrderId)removeOrder(expectedOwner,cpOrderId);
     pendingOrders.push({productCode:p.productCode,expectedOwner,orderId,at:Date.now()});
     upsertOrder(expectedOwner,{cpOrderId:orderId,productCode:p.productCode,owner:expectedOwner,state:'unknown',at:Date.now()});
     finish({ok:false,reason:'unknown',msg:'支付结果未知，订单已保留待核验，请勿重复支付'});
     return
    }
    if(code===10){
     removeOrder(expectedOwner,cpOrderId);
     finish({ok:false,reason:'cancelled',msg:'已取消支付'});
     return
    }
    if(code===8){
     removeOrder(expectedOwner,cpOrderId);
     finish({ok:false,reason:'failed',msg:'支付失败，未扣费发货'});
     return
    }
    if(code!==0){
     if(orderId!==cpOrderId)removeOrder(expectedOwner,cpOrderId);
     pendingOrders.push({productCode:p.productCode,expectedOwner,orderId,at:Date.now()});
     upsertOrder(expectedOwner,{cpOrderId:orderId,productCode:p.productCode,owner:expectedOwner,state:'unknown',at:Date.now()});
     finish({ok:false,reason:'unknown',msg:'支付结果未知，订单已保留待核验，请勿重复支付'});
     return
    }
    const r=recordVerifiedPurchase({
     g:expectedG,
     productCode:p.productCode,
     expectedOwner,
     currentOwner:nowSession.owner,
     orderId,
     clearTrial:clearItemTrial,
     onStory:realStory,
     persist:realPersist
    });
    if(r.ok)removeOrder(expectedOwner,cpOrderId);
    finish(r)
   }).catch(()=>{
    if(settled)return;
    pendingOrders.push({productCode:p.productCode,expectedOwner,orderId:cpOrderId,at:Date.now()});
    upsertOrder(expectedOwner,{cpOrderId,productCode:p.productCode,owner:expectedOwner,state:'unknown',at:Date.now()});
    finish({ok:false,reason:'error',msg:'支付状态未知，订单已记录，请勿重复支付'})
   })
  }catch{
   pendingOrders.push({productCode:p.productCode,expectedOwner,orderId:cpOrderId,at:Date.now()});
   upsertOrder(expectedOwner,{cpOrderId,productCode:p.productCode,owner:expectedOwner,state:'unknown',at:Date.now()});
   finish({ok:false,reason:'error',msg:'收银台启动失败，订单已记录待核验，请勿重复支付'})
  }
  return {ok:true,pending:true,product:p,cpOrderId}
 }
 function _resetLocks(){inFlight.clear();coinLocks.clear();pendingOrders.length=0;memOrders.clear()}
 return {
  SPORT_STYLES,VEHICLES,DISPATCH,WEAPONS,
  allProducts,byProductCode,vehicle,dispatch,weapon,carName,weaponCoinPrice,
  isSportStyle,isRmbSellable,rmbEnabled,isPending,orderState,lockCoin,unlockCoin,
  hasPermanent,isOwned,recordVerifiedPurchase,reconcilePending,buyRmb,pendingOrders,loadOrders,_resetLocks
 }
})();
if(typeof module!=='undefined'&&module.exports)module.exports=IapCatalog;
