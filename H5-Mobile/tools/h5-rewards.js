// Platform-only bridge. Each item has one durable, non-stacking receipt.
(()=>{
 const codes={weapon:'weapon_trial_180',vehicle:'vehicle_trial_180'};
 const video=1;
 let ready=false,pending=null;
 const owner=()=>window.park233?.getAccount()?.uid==null?'guest':'u:'+window.park233.getAccount().uid;
 const key=(kind,id)=>'park233:reward:'+owner()+':'+codes[kind]+':'+id;
 const cache=new Map();
 window.addEventListener('storage',()=>cache.clear());
 function read(k){
   if(!cache.has(k))cache.set(k,JSON.parse(localStorage.getItem(k)||'null'));
   return cache.get(k)
 }
 function until(kind,id){
   try{
     const r=read(key(kind,id));
     return r?.rewardCode===codes[kind]&&r.quantity===180&&r.until>Date.now()&&r.until<=Date.now()+180000?r.until:0
   }catch{return 0}
 }
 function play(kind,id,done){
   if(!ready||pending||!Object.hasOwn(codes,kind)||until(kind,id))return;
   let ctx;
   try{
     const k=key(kind,id);
     read(k);
     ctx={k,rewardCode:codes[kind],quantity:180,requestId:Array.from(crypto.getRandomValues(new Uint32Array(4))).join('-')}
   }catch{done(false,'存档不可用');return}
   pending=ctx;
   const timer=setTimeout(()=>finish(false,'广告超时'),180000);
   function finish(ok,msg){
     if(pending!==ctx)return;
     pending=null;clearTimeout(timer);done(ok,msg)
   }
   function callback(r){
     if(pending!==ctx)return;
     if(r?.code!==0||r.adType!==video||r.data?.type!==video)return finish(false,'广告不可用');
     const status=r.data.status;
     if(status===0||status===3)return;
     if(status!==4)return finish(false,status===1||status===2?'未完成观看':'广告播放失败');
     try{
       cache.delete(ctx.k);const old=read(ctx.k);
       if(ctx.k!==key(kind,id)||old?.requestId===ctx.requestId||old?.until>Date.now()||
          ctx.quantity!==180||ctx.rewardCode!==codes[kind])throw Error();
       localStorage.setItem(ctx.k,JSON.stringify({...ctx,until:Date.now()+ctx.quantity*1000}));cache.delete(ctx.k)
     }catch{console.warn('233 reward not saved');return finish(false,'试用未写入，请检查账号或存储空间')}
     finish(true,'试用已开始 · 3 分钟')
   }
   try{window.MetaH5Ad.showAd(video,callback)}catch{finish(false,'广告不可用')}
 }
 window.parkRewards={get ready(){return ready},get busy(){return !!pending},until,play};
 const script=document.createElement('script');
 script.async=true;script.src='https://cdn.233xyx.com/h5ad/metah5ad_v1.min.js';
 script.onload=()=>{
   try{window.MetaH5Ad.isAdSupport(video,r=>{ready=r?.code===0&&r.data===1&&typeof window.MetaH5Ad.showAd==='function'})}
   catch{ready=false}
 };
 document.head.appendChild(script)
})();
