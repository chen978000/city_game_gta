const quickIcons=[
 ['fold','折叠','M15 5l-7 7 7 7'],
 ['menu','菜单','M4 6h16M4 12h16M4 18h16'],
 ['task','任务','M5 21V3h15l-4 5 4 5H5'],
 ['store','商城','M4 11v9h16v-9M2 10l3-7h14l3 7Q19 15 15 10Q12 15 9 10Q5 15 2 10M9 20v-5h6v5'],
 ['cam','视角','M3 7h5l2-3h4l2 3h5v13H3z M16 13a4 4 0 1 1-8 0 4 4 0 1 1 8 0'],
 ['race','计时赛','M12 5a8 8 0 1 1-.1 0M10 2h4M12 10v4l3 1M18 6l2-2'],
 ['phone','手机','M6 2h12v20H6z M10 18h4M9 5h6']
];
let quickStamp='';
function updateQuick(u){
 const bar=$('quickCity'),g=guard;
 const hide=!u?.hp||!!gate||!!race||!!viewer||!!director||!!shootout||mutedUI||g.zombie||Subway.active()||RiverSport.active()||Takeover.active()||(typeof CrimeStory!=='undefined'&&CrimeStory.active());
 if(bar.hidden!==hide){bar.hidden=hide;document.body.classList.toggle('quickMode',!hide)}
 if(hide)return;
 const s=storyState(g),row=streetChapters[s.i],busy=playing(g)||!!u.workTarget||g.phase==='loot';
 const dot=hasGrowthDot(g);
 const camp=typeof CrimeStoryData!=='undefined'?CrimeStoryData.ensureCampaign(g):null;
 const nextCh=camp&&typeof CrimeStoryData!=='undefined'?CrimeStoryData.nextUnfinishedChapter(camp):null;
 const showCrime=!!nextCh&&!busy&&g.hiddenCrime!==nextCh.id&&!(camp?.clearedChapters||[]).includes('ch01');
 const stamp=s.i+':'+u.cash+':'+busy+':'+Number(dot)+':'+(showCrime?nextCh.id:'')+':'+g.done+':'+Math.floor(g.nextIn||0)+':'+g.touring;
 if(stamp===quickStamp){
   if(row&&row[2]>1&&!busy&&!showCrime){
     const meter=$('quickProgress');
     if(meter&&meter.textContent!==String(floor(s.n)))meter.textContent=floor(s.n)
   }
   const waveLbl=$('quickWaveLabel');
   if(waveLbl){
     const txt=g.touring?'漫游挑战':g.done>=captains.length?'无尽来袭':g.nextIn!=null?'异动 '+ceil(max(0,g.nextIn-1e-6))+'s':'挑战 '+nextStage(g)+' 级';
     if(waveLbl.textContent!==txt)waveLbl.textContent=txt;
     const waveBtn=waveLbl.closest('button');
     if(waveBtn)waveBtn.classList.toggle('imminent',!g.touring&&g.nextIn!=null&&g.nextIn<=5);
   }
   return
 }
 quickStamp=stamp;
 const taskBanner=showCrime
   ?'<section><button data-fast="crime"><strong>🎬 剧情 · '+nextCh.title+'</strong>开始章节　<b>+'+nextCh.budget+'</b></button><button data-fast="dismissCrime">×</button></section>'
   :(row&&!busy&&g.hiddenChapter!==s.i?'<section><button data-fast="track"><strong>街区 '+(s.i%10+1)+'/'+10+' · '+row[0]+(row[2]>1?' <span id="quickProgress">'+floor(s.n)+'</span>/'+row[2]:'')+'</strong>立即前往　<b>+'+row[3]+'</b></button><button data-fast="dismiss">×</button></section>':'');
 const waveText=g.touring?'漫游挑战':g.done>=captains.length?'无尽来袭':g.nextIn!=null?'异动 '+ceil(max(0,g.nextIn-1e-6))+'s':'挑战 '+nextStage(g)+' 级';
 const imminent=!g.touring&&g.nextIn!=null&&g.nextIn<=5;
 const waveBtnHtml='<button data-fast="wave" class="'+(imminent?'imminent':'')+'"><svg viewBox="0 0 24 24"><path d="M12 2c-4 0-7 3-7 7 0 2 1 4 3 6l-2 5h12l-2-5c2-2 3-4 3-6 0-4-3-7-7-7z"/></svg><span id="quickWaveLabel">'+waveText+'</span></button>';
 bar.innerHTML='<div>'+quickIcons.map(([id,title,path])=>'<button data-fast="'+id+'">'+(id==='task'&&dot?'<i class="taskDot"></i>':'')+'<svg viewBox="0 0 24 24"><path d="'+path+'"/></svg>'+title+'</button>').join('')+waveBtnHtml+'</div>'+
   '<button data-fast="wallet"><b>币</b> '+u.cash.toLocaleString()+'</button>'+taskBanner;
 if(bar.classList.contains('folded'))bar.querySelector('[data-fast=fold]').lastChild.textContent='展开';
 bar.onclick=e=>{
   const id=e.target.closest('button')?.dataset.fast;
   if(!id||gate)return;
   bootSound();
   if(id==='fold'){
     const folded=bar.classList.toggle('folded');
     bar.querySelector('[data-fast=fold]').setAttribute('aria-expanded',String(!folded));
     bar.querySelector('[data-fast=fold]').lastChild.textContent=folded?'展开':'折叠';return
   }
   if(id==='dismissCrime'){bar.querySelector('section').hidden=true;if(nextCh)g.hiddenCrime=nextCh.id;return}
   if(id==='dismiss'){bar.querySelector('section').hidden=true;g.hiddenChapter=s.i;return}
   if(id==='crime'&&nextCh)return CrimeStory.startChapter(nextCh.id);
   if(id==='track'&&row)return goChapter(row[1]);
   if(id==='menu')openMenu();
   if(id==='cam'){cycleCamera();syncGuard()}
   if(id==='task')storyMenu();
   if(id==='store')market();
   if(id==='phone')home();
   if(id==='wallet')localWallet();
   if(id==='wave')return acceptChallenge();
   if(id==='race'){if(playing(g)||g.phase==='loot')return notice('请先完成当前挑战并领取奖励');$('driveNow').click()}
 }
}
let marketView=null;
if(typeof window!=='undefined'&&typeof window.addEventListener==='function'){
 for(const ev of ['park233-rewards','park233-iap','park233-account']){
  window.addEventListener(ev,()=>{if(marketView&&typeof gate!=='undefined'&&gate==='pause'&&$('sheet')?.querySelector('.cityMarket'))marketView()})
 }
}
function market(kind='gun',filter='全部',pick='',message='',confirm=false){
 const u=soloUser(),g=guard;
 if(!u?.hp||me||inArena)return;
 marketView=()=>market(kind,filter,pick,'',confirm);
 const groups={gun:'武器',...(g.zombie?{}:{car:'载具'}),vest:'护甲',gear:'随身'};
 const fmt=n=>n.toLocaleString();
 const tag={pulse:'短枪',rapid:'速射',storm:'速射',fan:'散射',bolt:'精准',rail:'精准',arc:'能量',glaze:'能量',shell:'重火力',rift:'重火力',orbit:'重火力',nova:'重火力'};
 const all=kind==='car'?MotorNet.storeCars():kind==='gun'?Object.keys(soloGuns).map(id=>{
   const heavy=id==='nova',a=heavy?null:gearStats(id,g.level);
   return {id,name:weaponLabel(id),price:soloGuns[id][4],art:glyph(id),grade:heavy?4:ItemGrade.of(id),tag:tag[id],
     owned:!!g.unlocked[id]&&!g.leases?.[id],trial:g.leases?.[id],
     desc:(tag[id]==='重火力'?'可破坏建筑':'不可破坏建筑')+' · '+(heavy?'无限充能':id==='pulse'?'后坐力小，便于瞄准':arsenal[id].tip),
     stats:a?[['威力',round(a.hit*a.pellets),300],['射速',round(10/a.interval)/10,15],['弹匣',a.cap,50],['换弹',round(a.reload*10)/10,3]]:[]}
 }):kind==='vest'?OutfitData.vests.map(([name,n,price],i)=>({id:String(i),name,price,art:glyph('vest'),grade:i+1,tag:'护甲',desc:'购买后立即穿戴 · 护甲提升至 '+n,full:g.ward>=n})):
 Object.entries(OutfitData.catalog).filter(([,v])=>!v.stall&&!v.bound).map(([id,v])=>({id,name:Pack.itemName(id),price:v.price,art:glyph('wear'+v.slot),grade:ItemGrade.outfit(id),tag:v.slot==='bag'?'背包':v.slot==='aid'?'补给':'服饰',desc:Pack.description(id)}));
 if(kind==='gear')all.unshift({id:'aid',name:'急救包',price:25,art:glyph('firstAid'),grade:1,tag:'补给',desc:'立即恢复 32 点生命，冷却 15 秒',full:g.hp>=g.maxHP});
 const filters=['全部',...(['gun','car'].includes(kind)?['我的装备']:[]),...new Set(all.map(a=>a.tag))];
 const list=all.filter(a=>filter==='全部'||(filter==='我的装备'?a.owned||a.trial:a.tag===filter));
 const item=list.find(a=>a.id===pick)||list[0];
 const btn=(key,v,label,on)=>'<button data-'+key+'="'+v+'" class="'+(on?'sun':'')+'">'+label+'</button>';
 const tier=a=>'<small style="color:'+ItemGrade.hud(a.grade)+'">● '+ItemGrade.name(a.grade)+'</small>';
 const iapTagOf=(a)=>{
  if(a.owned||a.trial||typeof IapCatalog==='undefined')return '';
  const k=kind==='car'?'vehicle':kind==='gun'?'weapon':'';
  if(!k||!IapCatalog.isRmbSellable(k,a.id))return '';
  const sku=kind==='car'?IapCatalog.vehicle(a.id):IapCatalog.weapon(a.id);
  return sku?'<i class="iapTag">'+sku.yuan+' 元</i>':''
 };
 const cards=list.map(a=>'<button data-sku="'+a.id+'" style="color:'+ItemGrade.hud(a.grade)+'" class="'+(item===a?'picked':'')+'">'+tier(a)+a.art+'<span>'+a.name+'</span><b>'+(a.trial?'试用中':a.owned?'已拥有':fmt(a.price)+' 金币')+'</b>'+iapTagOf(a)+'</button>').join('');
 let detail='';
 if(item){
   const a=item,poor=u.cash<a.price,car=kind==='car',ads=window.parkRewards;
   const equipped=kind==='gun'&&(a.id==='nova'?g.slot===2:g.slot===0&&g.path===a.id);
   const iapKind=car?'vehicle':kind==='gun'?'weapon':'';
   const iapSku=iapKind&&typeof IapCatalog!=='undefined'&&IapCatalog.isRmbSellable(iapKind,a.id)?(car?IapCatalog.vehicle(a.id):IapCatalog.weapon(a.id)):null;
   const rmbOn=!!(iapSku&&!a.owned&&IapCatalog.rmbEnabled());
   const pState=rmbOn?(IapCatalog.orderState?.(iapSku.productCode)||(IapCatalog.isPending(iapSku.productCode)?'pending':null)):null;
   const pending=!!pState;
   const rmbText=pState==='inflight'?'支付处理中…':pState?'订单待核验':iapSku?.yuan+' 元购买';
   const rmbBtn=iapSku&&!a.owned?(rmbOn?'<button data-rmb class="rmbBtn" '+(pending?'disabled':'')+'>'+rmbText+'</button>':
     '<button data-rmb class="rmbBtn rmbLocked" title="点击查看内购条件或登录 233 账号">'+iapSku.yuan+' 元 · '+IapCatalog.lockedLabel()+'</button>'):'';
   const buy=car?(a.owned?'查看车库':'购车与试驾'):a.owned?(equipped?'已装备':'立即装备'):a.full?'无需补充':poor?'还差 '+fmt(a.price-u.cash)+' 金币':confirm?'确认购买 · '+fmt(a.price)+' 金币':fmt(a.price)+' 金币购买';
   const trialBtn=a.trial?btn('wear','',(car?'领取试用车':'装备试用')+' · '+trialTime(a.trial)):
     (kind==='gun'||car)&&!a.owned?(ads?.ready?'<button data-video '+(ads.busy?'disabled':'')+'>观看激励视频，试用 1 分钟</button>':
       '<button data-video class="adLocked" '+(ads?.busy?'disabled':'')+' title="点击检测 233 广告环境或查看原因">'+adRetryLabel()+'</button>'):'';
   detail='<div class="showcase" style="color:'+ItemGrade.hud(a.grade)+'">'+a.art+'</div><h3>'+a.name+tier(a)+'</h3><div class="meters">'+(a.stats||[]).map(([label,n,cap])=>'<span>'+label+'<i style="--val:'+min(100,100*n/cap)+'%"></i>'+n+'</span>').join('')+'</div><p>'+(message||a.desc)+'</p><footer>'+
    (confirm?btn('cancel','','取消'):trialBtn+rmbBtn)+
    '<button data-buy class="sun" '+(pending||!car&&(a.full||(!a.owned&&poor)||a.owned&&equipped)?'disabled':'')+'>'+buy+'</button></footer>'
 }
 const old=$('sheet').querySelector('.shopGrid'),scroll=old?.scrollTop||0;
 openSheet('pause','<section class="cityMarket"><header><button data-exit>‹　商城</button><div>'+btn('mode','all','▣ 商品',filter!=='我的装备')+btn('mode','own','我的装备',filter==='我的装备')+'</div><button data-earn>'+fmt(u.cash)+' 金币　<em>＋</em></button></header><nav>'+Object.entries(groups).map(([id,name])=>btn('kind',id,name,kind===id)).join('')+'</nav><div class="marketTabs">'+filters.filter(v=>v!=='我的装备').map(v=>btn('filter',v,v,filter===v)).join('')+'</div><div class="shopGrid">'+(cards||'<p>暂无装备</p>')+'</div><aside>'+detail+'</aside></section>');
 $('sheet').classList.add('storyOpen');
 const root=$('sheet').querySelector('.cityMarket');
 if(pick)root.querySelector('.shopGrid').scrollTop=scroll;
 root.querySelector('.marketTabs .sun')?.scrollIntoView({inline:'nearest',block:'nearest'});
 root.onclick=e=>{
   const b=e.target.closest('button');if(!b||b.disabled||guard!==g)return;
   const d=b.dataset;
   if('exit'in d)return g.zombie?zombieResume():resumeGame();
   if('earn'in d)return storyMenu();
   if(d.kind)return market(d.kind);
   if(d.filter)return market(kind,d.filter);
   if(d.mode)return market(d.mode==='own'&&kind!=='car'?'gun':kind,d.mode==='own'?'我的装备':'全部');
   if(d.sku)return market(kind,filter,d.sku);
   if(!item)return;
   const k=item.id;
   if('cancel'in d)return market(kind,filter,k);
   if('video'in d){
     if(!window.parkRewards?.ready){
      return probeAdSupport(msg=>{if(root.isConnected)market(kind,filter,k,msg)},()=>{
       if(root.isConnected)market(kind,filter,k)
      },b)
     }
     if(kind==='car')return MotorNet.tryDemo(+k,b,(msg,ok)=>ok?resumeGame():market(kind,filter,k,msg));
     return tryWeapon(g,k,b,msg=>market(kind,filter,k,msg))
   }
   if('rmb'in d&&typeof IapCatalog!=='undefined'){
     if(!IapCatalog.rmbEnabled())return IapCatalog.promptLocked(msg=>{if(typeof toast==='function')toast(msg,3);if($('sheet').querySelector('.cityMarket'))market(kind,filter,k,msg)},()=>{if($('sheet').querySelector('.cityMarket'))market(kind,filter,k)});
     return IapCatalog.buyRmb(kind==='car'?'vehicle':'weapon',kind==='car'?+k:k,res=>{if(root.isConnected&&guard===g)market(kind,filter,k,res?.msg||'')})
   }
   if('buy'in d||'wear'in d){
     if(kind==='car'){
       if('wear'in d){if(MotorNet.claimDemo(+k))return resumeGame();return market(kind,filter,k,'请下车并移至开阔处')}
       return MotorNet.inspect(+k)
     }
     if('wear'in d&&item.trial<=Date.now()){reconcileTrials(g);return market(kind,filter,k,'试用已结束')}
     if(item.owned||'wear'in d){Pack.shopSelect(k);return g.zombie?zombieResume():resumeGame()}
     if(!confirm)return market(kind,filter,k,'购买后余额 '+fmt(u.cash-item.price),true);
     b.disabled=true;
     const result=Pack.shopSolo(kind==='gear'&&k==='aid'?'aid':kind,k);
     market(kind,filter,k,result)
   }
 }
}
