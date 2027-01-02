// Platform-only bridge. Each item has one durable, non-stacking receipt.
(()=>{
 const codes={weapon:'weapon_trial_60',vehicle:'vehicle_trial_60'};
 const legacyCodes={weapon:'weapon_trial_180',vehicle:'vehicle_trial_180'};
 const video=1;
 let ready=false,pending=null,detail='等待检测',lastVideo='未播放';
 const owner=()=>window.park233?.getAccount()?.uid==null?'guest':'u:'+window.park233.getAccount().uid;
 const key=(kind,id)=>'park233:reward:'+owner()+':'+codes[kind]+':'+id;
 const legacyKey=(kind,id)=>'park233:reward:'+owner()+':'+legacyCodes[kind]+':'+id;
 const cache=new Map();
 window.addEventListener('storage',()=>cache.clear());
 function read(k){
   if(!cache.has(k))cache.set(k,JSON.parse(localStorage.getItem(k)||'null'));
   return cache.get(k)
 }
 function readActive(k,code,qty,maxMs){
   try{
     const r=read(k),now=Date.now();
     return r?.rewardCode===code&&r.quantity===qty&&r.until>now&&r.until<=now+maxMs?r.until:0
   }catch{return 0}
 }
 function until(kind,id){
   if(!Object.hasOwn(codes,kind))return 0;
   return readActive(key(kind,id),codes[kind],60,60000)||readActive(legacyKey(kind,id),legacyCodes[kind],180,180000)
 }
 function clear(kind,id){
   if(!Object.hasOwn(codes,kind))return;
   if(pending?.k===key(kind,id))pending.revoked=true;
   for(const k of [key(kind,id),legacyKey(kind,id)]){
     try{localStorage.removeItem(k)}catch{}
     cache.delete(k)
   }
 }
 function play(kind,id,done){
   if(!ready||pending||!Object.hasOwn(codes,kind)||until(kind,id))return;
   let ctx;
   try{
     const k=key(kind,id);
     read(k);
     ctx={k,rewardCode:codes[kind],quantity:60,requestId:Array.from(crypto.getRandomValues(new Uint32Array(4))).join('-')}
   }catch{done(false,'存档不可用');return}
   show(ctx,done,()=>{
     try{
       cache.delete(ctx.k);cache.delete(legacyKey(kind,id));
       const old=read(ctx.k);
       if(ctx.revoked||ctx.k!==key(kind,id)||old?.requestId===ctx.requestId||until(kind,id)||
          ctx.quantity!==60||ctx.rewardCode!==codes[kind])throw Error();
       localStorage.setItem(ctx.k,JSON.stringify({...ctx,until:Date.now()+ctx.quantity*1000}));cache.delete(ctx.k)
     }catch{return [false,'试用未写入，请检查账号或存储空间']}
     return [true,'试用已开始 · 1 分钟']
   })
 }
 // A completed video belongs to one outstanding salary, never to a timed trial.
 function wage(done){
   if(!ready||pending)return done(false,'广告暂不可用，请稍后重试');
   const account=owner();
   show({account},done,()=>account===owner()?[true,'已完成观看']:[false,'账号已切换'])
 }
 function show(ctx,done,reward){
   pending=ctx;
   const timer=setTimeout(()=>finish(false,'广告超时'),180000);
   function finish(ok,msg){
     if(pending!==ctx)return;
     pending=null;clearTimeout(timer);lastVideo=msg;done(ok,msg)
   }
   function callback(r){
     if(pending!==ctx)return;
     if(r?.code!==0||r.adType!==video||r.data?.type!==video)return finish(false,'广告不可用');
     const status=r.data.status;
     if(status===0||status===3)return;
     if(status!==4)return finish(false,status===1||status===2?'未完成观看':'广告播放失败');
     finish(...reward())
   }
   try{window.MetaH5Ad.showAd(video,callback)}catch{finish(false,'广告不可用')}
 }
 let status='loading',loading=false,probeId=0,retryCount=0,retryTimer;
 const retryDelays=[800,2500,6000];
 function notify(){
   try{
     if(typeof window.dispatchEvent==='function'&&typeof CustomEvent==='function'){
       window.dispatchEvent(new CustomEvent('park233-rewards',{detail:{ready,status}}))
     }
   }catch{}
 }
 function setReady(nextReady,nextStatus){
   const changed=ready!==nextReady||status!==nextStatus;
   ready=nextReady;status=nextStatus;
   if(changed)notify()
 }
 function probe(cb){
   clearTimeout(retryTimer);
   const ad=window.MetaH5Ad;
   if(!ad||typeof ad.isAdSupport!=='function'||typeof ad.showAd!=='function'){
     detail='SDK 未加载';setReady(false,'unavailable');
     cb?.(false);
     return
   }
   const id=++probeId;
   let settled=false;
   const finish=(ok,reason)=>{
     if(settled)return;
     settled=true;
     clearTimeout(timer);
     if(id!==probeId){cb?.(ready);return}
     detail=ok?'可用':reason||'检测超时';
     setReady(ok,ok?'ready':'unsupported');
     if(!ok&&retryCount<retryDelays.length){
       const wait=retryDelays[retryCount++];
       retryTimer=setTimeout(()=>{if(!ready&&!pending)probe()},wait)
     }
     cb?.(ok)
   };
   const timer=setTimeout(()=>finish(false),8000);
   try{
     ad.isAdSupport(video,r=>{
       const typeOk=r&&(r.adType==null||r.adType===video);
       const dataOk=r?.data===1;
       finish(!!(r&&r.code===0&&typeOk&&dataOk&&typeof window.MetaH5Ad?.showAd==='function'),r?.code===0?'平台未返回支持标记':r?.message==='please run in mobile environment'?'未识别客户端桥接':'平台检测失败')
     })
   }catch{finish(false,'检测异常')}
 }
 function refresh(cb){
   if(loading||pending){cb?.(false);return}
   retryCount=0;
   if(window.MetaH5Ad?.isAdSupport&&window.MetaH5Ad?.showAd)return probe(cb);
   load(cb)
 }
 function load(cb){
   loading=true;
   setReady(false,'loading');
   const script=document.createElement('script');
   let done=false;
   const timer=setTimeout(()=>complete(false),12000);
   function complete(ok){
     if(done)return;
     done=true;loading=false;clearTimeout(timer);
     if(ok||window.MetaH5Ad?.isAdSupport)return probe(cb);
     script.remove?.();
     setReady(false,'unavailable');cb?.(false)
   }
   script.async=true;script.src='https://cdn.233xyx.com/h5ad/metah5ad_v1.min.js';
   script.onload=()=>complete(true);
   script.onerror=()=>complete(false);
   document.head.appendChild(script)
 }
 window.parkRewards={get detail(){return detail},get lastVideo(){return lastVideo},get ready(){return ready},get busy(){return !!pending},get status(){return status},until,clear,play,wage,refresh};
 function retryFailedLoad(){
   // Some WebViews resume without a visibility transition after a failed cold start.
   if((status==='unavailable'||status==='unsupported')&&!loading&&!pending)refresh()
 }
 window.addEventListener('online',retryFailedLoad);
 window.addEventListener('focus',retryFailedLoad);
 if(typeof document!=='undefined'&&typeof document.addEventListener==='function'){
   document.addEventListener('resume',retryFailedLoad);
   document.addEventListener('visibilitychange',()=>{if(!document.hidden&&!loading&&!ready&&!pending)refresh()})
 }
 refresh()
})();
