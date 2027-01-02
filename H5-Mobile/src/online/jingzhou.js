// 京州生活线：园区公寓 C 区出租房、每月 500 房租、三个朋友的电话、只读的京州新报。
// Pure rules stay inside this closure so node tests can require it without a DOM.
const Jingzhou=(()=>{
 const RENT=500,PERIOD=10,GRACE=3,FINE=10,MAX_NEWS=40,MAX_HEART=5;
 const RENTAL=Object.freeze({id:'parkc',name:'园区公寓 · C 区',layout:'一室一厅',landlord:'陈叔'});
 const FRIENDS=[
  {id:'pang',name:'胖娃',who:'隔壁工位',act:'台球',line:'下班没得？楼下台球，输的请火锅。',done:'和胖娃打了两局台球，输的请火锅。'},
  {id:'yao',name:'幺妹',who:'大学同学，在京州东路站柜台',act:'火锅',line:'在不在？晚上整一顿火锅，我请。',done:'和幺妹吃了顿火锅，她讲了一晚上柜台上的事。'},
  {id:'qiang',name:'强哥',who:'网约车司机，也修车',act:'钓鱼',line:'江边走不走？我带了杆。',done:'跟强哥在江边坐了一下午，钓上来一条小的。'}
 ];
 const FLAVOR=[
  '京州水务：京江水位偏低，夜间江边步道照常开放。',
  '京州气象：明日多云，午后有短时阵雨。',
  '京州公交：三号线末班车延后十分钟。',
  '京州新报：软件园 D 区夜间施工，居民反映噪音扰民，已责令整改。',
  '京州新报：233乐园 新作《京州生活》开放内测预约。'
 ];
 let owner=null,lastHour=-1,callClock=0,calling='';
 function num(v,lo,hi,d){return Number.isSafeInteger(v)&&v>=lo&&v<=hi?v:d}
 function hasHome(g){return Array.isArray(g?.cityHomes)&&g.cityHomes.length>0}
 function ensure(g){
  if(!g||typeof g!=='object')return null;
  let s=g.jz;
  if(!s||typeof s!=='object'||Array.isArray(s))s=g.jz={};
  if(!s.rent||typeof s.rent!=='object')s.rent={};
  const r=s.rent;
  r.day=num(r.day,0,1e9,0);
  r.due=num(r.due,1,1e9,PERIOD);
  r.paid=num(r.paid,0,1e9,0);
  r.arrears=num(r.arrears,0,1e9,0);
  r.fine=num(r.fine,0,1e9,0);
  r.locked=!!r.locked;
  if(!s.fr||Array.isArray(s.fr)||typeof s.fr!=='object')s.fr={};
  for(const f of FRIENDS){
   if(!s.fr[f.id]||typeof s.fr[f.id]!=='object')s.fr[f.id]={};const o=s.fr[f.id];
   o.h=num(o.h,0,MAX_HEART,0);
   o.lastDay=num(o.lastDay,-1,1e9,-1);
   o.met=num(o.met,-1,1e9,-1);
  }
  if(!Array.isArray(s.news))s.news=[];
  s.news=s.news.filter(n=>n&&typeof n.t==='string').slice(-MAX_NEWS).map(n=>({d:num(n.d,0,1e9,0),t:n.t}));
  s.intro=num(s.intro,0,1,0);
  s.homes=num(s.homes,0,1e9,0);
  if(!Number.isFinite(s.hour)||s.hour<0||s.hour>=24)delete s.hour;
  s.fame=num(s.fame,0,100,0);s.camps=num(s.camps,0,63,0);
  if(s.incoming&&s.incoming!=='alarm'&&!byAct(s.incoming))delete s.incoming;
  const q=s.trip;if(q&&(!byAct(q.act)||byAct(q.act).id!==q.id||!['meet','go','play'].includes(q.stage)||![q.x,q.y,q.z].every(Number.isFinite)))delete s.trip;
  return s;
 }
 function restore(g,data){
  if(!g||!data||typeof data!=='object')return null;
  g.jz=data;
  if(data.trip&&data.trip.day===data.rent?.day&&typeof data.trip==='object')data.trip.ongoing=true;
  return ensure(g);
 }
 // 一天过去：先数日子，再决定这个月是交租、宽限，还是锁门。
 // 返回 {cash, event, amount}，事件为 '' | 'paid' | 'arrears' | 'locked' | 'home'。
 function rollover(g,cash){
  const s=ensure(g),r=s.rent;
  r.day++;
  if(hasHome(g)||s.settled){s.homes=Math.max(s.homes,g.cityHomes.length);return {cash,event:'home',amount:0}}
  if(r.day<r.due)return {cash,event:'',amount:0};
  const owed=RENT+r.fine;
  if(cash>=owed){
   r.locked=false;r.paid++;r.arrears=0;r.fine=0;r.due=r.day+PERIOD;
   return {cash:cash-owed,event:'paid',amount:owed}
  }
  r.arrears++;r.fine+=FINE;s.fame=Math.max(0,s.fame-2);
  if(r.arrears>GRACE&&!r.locked){r.locked=true;return {cash,event:'locked',amount:0}}
  return {cash,event:r.locked?'locked':'arrears',amount:0}
 }
 function pushNews(g,text){
  const s=ensure(g);if(!s||typeof text!=='string'||!text)return;
  const d=s.rent.day;
  if(s.news.length&&s.news[s.news.length-1].t===text&&s.news[s.news.length-1].d===d)return;
  s.news.push({d,t:text});
  if(s.news.length>MAX_NEWS)s.news.splice(0,s.news.length-MAX_NEWS);
 }
 // 接电话：接、回短信、挂断。返回变化后的心数与事件。
 function reply(g,id,how){
  const s=ensure(g),f=FRIENDS.find(x=>x.id===id);
  if(!s||!f)return null;
  const o=s.fr[id],day=s.rent.day;
  if(how==='take')return {heart:o.h,event:'meet',text:'请先去接朋友'};
  if(how==='hang'){lose(o,day);return {heart:o.h,event:'hang',text:'电话挂断了。'}}
  return {heart:o.h,event:'sms',text:'回了条短信：忙完找你。'}
 }
 function dueIn(s){return Math.max(0,s.rent.due-s.rent.day)}
 function owedNow(s){return RENT+s.rent.fine}
 function brief(s,cash,en){
  if(s.rent.locked)return en?'Door is locked. Owed ¥'+owedNow(s):'门被换锁了：还欠 ¥'+owedNow(s);
  const days=dueIn(s);
  const tail=en?(days<=1?'Rent due tomorrow':'Rent in '+days+' days'):(days<=1?'明天交租':'距交租 '+days+' 天');
  return tail+'　·　'+(en?'Wallet ':'钱包 ')+money(cash);
 }
 // ---------------------------------------------------------------- UI
 function noteLine(s,open){
  const r=s.rent;
  if(open&&r.arrears)return '欠租 '+owedNow(s)+'，请在手机「我的房产」补缴。';
  if(open&&r.paid)return '已交租 · 下次还有 '+dueIn(s)+' 天，月租 500。';
  if(open)return '便签上写着：「房租每月 30 号，500，转我。——陈叔」<br>背面一行小字：500 = 5 个班。';
  if(r.locked)return '门锁换了。里面那盏灯还亮着，进不去。';
  if(r.arrears>0)return '冰箱上多了张条：「小同志，这个月宽限你三天。」';
  return '屋里就一张床、一台电脑，还有没拆的行李箱。';
 }
 function roomHtml(s,g){
  const cash=Mahjong.money(g),r=s.rent;
  return '<section class="jz jzRoom" role="dialog" aria-label="出租屋">'+
   '<div class="jzRoomScene"><span class="jzLamp"></span><span class="jzWindow"></span><span class="jzBed"></span><span class="jzFridge"></span><span class="jzDesk"></span></div>'+
   '<h2>园区公寓 · C 区</h2><p class="jzSub">一室一厅　月租 500　押金已付</p>'+
   '<p class="jzBrief" id="jzBrief">'+esc(brief(s,cash))+'</p>'+
   '<div class="jzGrid">'+
    '<button type="button" id="jzBed" data-jz="bed"><b>床</b><small>睡到早上 08:00</small></button>'+
    '<button type="button" id="jzFridge" data-jz="fridge"><b>冰箱</b><small>那张便签</small></button>'+
    '<button type="button" id="jzPC" data-jz="pc"><b>电脑</b><small>去 233乐园 上班</small></button>'+
    '<button type="button" id="jzWin" data-jz="win"><b>窗</b><small>看京江</small></button>'+
    '<button type="button" id="jzUp" data-jz="up" class="jzWide"><b>环顾房间</b><small>在公寓里自由走动</small></button>'+
    '<button type="button" id="jzDoor" data-jz="door" class="jzPrimary"><b>门</b><small>出门</small></button>'+
   '</div><p class="jzNote" id="jzNote">'+noteLine(s,false)+'</p></section>'
 }
 function askHome(){
  const g=guard;if(!g||me||gate||g.zombie)return;
  const id=g.cityHomes?.at(-1)||RENTAL.id,h=ChengduHomes.status(id);
  const blocked=()=>playing(g)||Police.active()||race||shootout||workShift?.kind||player.swim||g.ended;
  if(blocked())return toast('请结束当前活动并回到安全区域再回家',2);
  if(!hasHome(g)&&ensure(g).rent.locked)return homeList(false);
  if(!h?.available)return toast('住宅正在抢修',2);
  openSheet('ask','<div class="window confirmBox"><h2>回家与房产</h2><p>'+esc(h.name)+(vehicle?' · 载具留在原地':'')+'</p><button class="launch" id="jzHomeYes">确认回家</button><button class="onBtn" id="jzEstate">查看房产与租约</button><button class="back" id="jzHomeNo">取消</button></div>');
  $('jzEstate').onclick=()=>{closeSheet(true);homeList(false)};
  $('jzHomeNo').onclick=()=>closeSheet(true);
  $('jzHomeYes').onclick=()=>{
   closeSheet(true);
   if(g!==guard||blocked())return;
   stopWalk();
   if(vehicle?.rig)returnRig();else if(vehicle)board();
   if(!moveTo(id,true))return toast('暂时无法回家，请先下车',2);
   if(id===RENTAL.id)openRoom();else toast('到家了 · '+h.name,2)
  }
 }
 function openRoom(){
  const g=guard;if(!g||me)return;
  if(typeof document!=='undefined'&&(vehicle||race||player.swim||playing(g)||Police.active()))return phoneToast('请结束当前活动再回家');
  if(gate==='phone'){close();return askHome()}
  if(hasHome(g)||g.jz?.settled||g.jz?.rent.locked)return homeList(false);
  const s=ensure(g);
  openSheet('ask',roomHtml(s,g));
  const note=()=>{const n=$('jzNote');if(n)n.innerHTML=noteLine(s,note.open)};
  const bed=$('jzBed'),fridge=$('jzFridge'),pc=$('jzPC'),win=$('jzWin'),up=$('jzUp'),door=$('jzDoor');
  if(bed)bed.onclick=()=>{closeSheet(true);ChengduHomes.lieDown(RENTAL.id)};
  if(fridge)fridge.onclick=()=>{note.open=!note.open;note()};
  if(win)win.onclick=()=>{note.open=false;const n=$('jzNote');if(n)n.textContent='窗外是京江，对岸的双塔还亮着几层灯。'};
  if(pc)pc.onclick=()=>{closeSheet(true);if(typeof commute==='function')commute()};
  if(up)up.onclick=()=>{
   if(s.rent.locked)return void toast('门锁换了，先把房租补上。',2.6);
   closeSheet(true);
   if(typeof estateAction==='function')estateAction('home',RENTAL.id);
   else toast(RENTAL.name,2)
  };
  if(door)door.onclick=()=>{closeSheet(true);moveTo(RENTAL.id,false);toast('出门。今天第 '+(s.rent.day+1)+' 天',2.2)};
 }
 function openNews(filter=''){
  const g=guard;if(!g)return;
  const s=ensure(g);
  const rows=s.news.slice().reverse();
  const html='<div class="jz jzNews"><div class="jzNewsHead"><b>京州新报</b><small>只报事，不指路</small></div>'+
   (rows.length?rows.map((n,i)=>'<button type="button" data-news="'+i+'" class="jzNewsRow"><b>第 '+(n.d+1)+' 天</b><span>'+esc(n.t)+'</span></button>').join(''):'<p class="onNote">今天还没有新闻。</p>')+
   '</div>';
  const page=phone('京州新报','<input id="jzSearch" placeholder="搜索京州新报" />'+html);
  const search=page.querySelector('#jzSearch');
  page.onclick=e=>{
   const b=e.target.closest('[data-news]');if(!b)return;
   const n=rows[Number(b.dataset.news)],query=search.value;
   const detail=phone('京州新报','<article class="jzArticle"><small>京州新报　·　第 '+(n.d+1)+' 天</small><h2>'+esc(n.t.split(/[，。！？：]/)[0])+'</h2><p>'+esc(n.t)+'</p><button class="onBtn" id="jzNewsBack">返回报纸</button></article>',()=>openNews(query));
   detail.querySelector('#jzNewsBack').onclick=()=>openNews(query)
  };
  search.oninput=e=>{for(const row of page.querySelectorAll('.jzNewsRow'))row.hidden=!row.textContent.includes(e.target.value.trim())};
  search.value=filter;search.oninput({target:search});
 }
 function incomingCall(title,f){
  const el=phone(title,'<section class="jz jzCall"><div class="jzCallBody"><small>'+title+'</small>'+
   '<div class="jzCallTop"><span class="jzCallAvatar">'+avatar(FRIENDS.findIndex(x=>x.id===f.id)+1)+'</span><b>'+esc(f.name)+'</b><small>'+esc(f.who)+'　·　'+esc(f.act)+'</small></div>'+
   '<p class="jzCallLine">「'+esc(f.line)+'」</p></div>'+
   '<div class="jzCallBtns">'+
    '<button type="button" id="jzTake" class="jzPrimary">接听</button>'+
    '<button type="button" id="jzSms">回短信 · 忙完找你</button>'+
    '<button type="button" id="jzHang">挂断</button>'+
   '</div></section>');
  return el
 }
 const outings={
  hotpot:['yao','火锅','我带了两碟香油，来接我吃火锅吧！','下锅涮熟，吃一口'],
  pool:['pang','台球','下班来接我？一号桌还空着。','打完一局，清掉六颗球'],
  playFish:['qiang','钓鱼','我带了杆，接我去水边吧！','钓上一条鱼'],
  parkRides:['yao','游乐场','陪我坐小龙滑车吧，这回我敢睁眼了。','坐完滑车或玩一局碰碰车'],
  cards:['pang','斗地主','接我去茶馆，今天我可不让牌。','到茶馆右侧打完一局'],
  race:['qiang','赛车','来接我，咱俩去跑一场！','到场点邀约，跑完一场'],
  rowing:['yao','划船','一起划船去，我负责左边！','在公园木船上划六桨'],
  ping:['pang','乒乓球','接我下班呗，带了两个拍子。','打一局乒乓球']
 };
 const names=Object.keys(outings);
 const friend=id=>FRIENDS.find(f=>f.id===id);
 const byAct=k=>Object.hasOwn(outings,k)?friend(outings[k][0]):null;
 let marker=null,person=null,car=null,banner=null,refresh=0,ringAge=0,first=true,oldPin=-1;
 function detach(){
  if(car&&car.motorPeople===passengers)car.motorPeople=null;
  car=passengers=null
 }
 let passengers=null;
 let auto=null;
 function stopWalk(){auto=null;refresh=0}
 function navigate(){
  const g=guard,s=g.jz,q=s.trip;
  if(auto)return stopWalk();
  if(calling||parkRide(q)||q?.stage==='play'&&hypot(player.x-q.x,player.z-q.z)<5)return contacts();
  if(!q&&s.rent.arrears)return earnings(g);
  if(!q&&(s.worked||hasHome(g)))return contacts();
  if(vehicle||player.swim||player.fly||player.stool||playing(g)||Police.active()||CrownWalk.active)return toast('请在安全区域步行寻路',2);
  const id=g.cityHomes?.at(-1)||RENTAL.id,h=ChengduHomes.status(id);
  if(h&&abs(player.y-h.home.y)<1&&hypot(player.x-h.x,player.z-h.z)<24)moveTo(id,false);
  if(q&&!route(q))return toast('暂时找不到目的地',2);
  auto={q,stage:q?.stage,x:q?.x??-165,z:q?.z??192,px:player.x,pz:player.z,stuck:0,wait:0};
  refresh=0
 }
 function walk(x,z,t){
  const a=auto;
  if(!a||abs(x)+abs(z)>.1||gate||isDown('Space')||player.fly||player.swim||player.stool||guard!==owner||playing(guard)||Police.active()||guard.jz.trip!==a.q||a.stage==='meet'&&a.q.stage!=='meet')return stopWalk();
  const dist=blip(player,a);
  if(dist<2.2){
   stopWalk();
   if(!a.q)toast('已到 D4 楼下 · 手机可进入游戏开发',3);
   return
  }
  if(hypot(a.px-player.x,a.pz-player.z)>.4){a.px=player.x;a.pz=player.z;a.stuck=0}
  if((a.stuck+=t)>3){stopWalk();return toast('前方受阻 · 移动后可重新寻路',2)}
  if((a.wait-=t)<=0||!a.way||blip(player,a.way)<.6){
   const line=dist>60&&a.q&&pin===marker?.id?RouteLine.update():null;
   a.way=dist<5?a:CrownWalk.plan(line?{x:player.x+line.dx,z:player.z+line.dz}:a);a.wait=.43
  }
  const dx=a.way.x-player.x,dz=a.way.z-player.z,r=max(.1,hypot(dx,dz)),angle=player.a;
  return {x:(dx*cos(angle)+dz*sin(angle))/r,z:(dx*sin(angle)-dz*cos(angle))/r}
 }
 function clearRoute(){
  stopWalk();
  if(marker&&typeof pin!=='undefined'&&pin===marker.id){pin=oldPin;RouteLine.reset()}
  marker=person=null;oldPin=-1;detach()
 }
 function hide(){
  if(banner)banner.hidden=true;
  if(jobCard)jobCard.hidden=true;
  if(typeof document!=='undefined'){
   $('onMobile')?.classList.remove('jzRing');$('quickCity')?.classList.remove('jzRing','jzGuiding')
  }
 }
 function reset(){
  clearRoute();hide();jobLeft=jobCheck=0;owner=null;calling='';ringAge=callClock=refresh=0;first=true;lastHour=-1
 }
 function pickVenue(k,preferred){
  AtlasPlaces.sync();
  const type=k==='cards'?[51]:k==='race'?[47]:leisure[k]?.[0]||k;
  let best=null,d=Infinity;
  for(const p of AtlasPlaces.all){
   if(!(Array.isArray(type)?type.includes(p.d.id):p.kind===type)||p.d.blocked||!AtlasPlaces.live(p))continue;
   if(p.d.id===preferred)return p.d;
   const gap=hypot(player.x-p.d.a,player.z-p.d.b);
   if(gap<d){best=p;d=gap}
  }
  return best?.d
 }
 function route(q){
  let d;
  if(q.stage==='meet'){
   const p=MapLanding.mark(q.x,q.z);
   if(!p||p.d.blocked)return false;
   d=p.d;d.short=d.name='接'+friend(q.id).name+' · '+q.place;
   MapLanding.save(d.id);
   q.x=d.a;q.z=d.b;q.y=d.feet
  }else{
   d=pickVenue(q.act,q.venue);
   if(!d)return false;
   q.venue=d.id;q.x=d.a;q.z=d.b
  }
  if(!marker)oldPin=pin===900||pin===901?-1:pin;
  marker=d;pin=d.id;RouteLine.reset();return true
 }
 function accept(g,k){
  const s=ensure(g),f=byAct(k);
  if(me||!f||s.trip||s.rent.day===s.fr[f.id].met||s.fr[f.id].quiet>s.rent.day||inGameTime()>=21||inGameTime()<8)return false;
  const [x,z,place]=f.id==='pang'?[-165,192,'D4 楼下']:f.id==='yao'?[-410,97,'公寓路口']: [-390,101,'车站旁'];
  const q={id:f.id,act:k,x,z,place,stage:'meet',day:s.rent.day,ongoing:true};
  if(!route(q))return false;
  s.trip=q;refresh=0;saveSoon();toast('先接'+f.name+' · '+place+'，步行或开车均可',3);
  return true
 }
 function lose(o,day){
  o.h=Math.max(0,o.h-1);if(!o.h)o.quiet=day+3
 }
 function endTrip(g){
  const s=g.jz,q=s.trip;if(!q)return;
  const o=s.fr[q.id];o.misses=(o.misses||0)+1;
  if(o.misses>=2){o.misses=0;lose(o,s.rent.day)}
  delete s.trip;clearRoute();hide();saveSoon()
 }
 function validDay(q,day){
  return q.day===day||q.ongoing===true&&Number.isSafeInteger(q.day)&&q.day>=0&&q.day<day
 }
 function complete(g,k){
  const s=g?.jz,q=s?.trip;
  if(!q||q.stage!=='play'||q.act!==k||!validDay(q,s.rent.day)||byAct(k)?.id!==q.id)return null;
  delete s.trip;const o=s.fr[q.id];o.misses=0;o.quiet=0;
  o.h=Math.min(5,o.h+1);o.met=s.rent.day;g.energy=(g.energy||0)+1;
  return '和'+friend(q.id).name+'完成'+outings[k][1]+' · '+o.h+'/5 心 · 精力 +1'
 }
 function finish(k){
  if(me||guard!==owner)return;
  const text=complete(guard,k);if(!text)return;
  clearRoute();hide();saveSoon();toast(text,3);sfx('chime')
 }
 function companion(k){
  const q=guard?.jz?.trip;
  return !me&&q?.stage==='play'&&q.act===k?friend(q.id).name:''
 }
 function draw(){
  if(person&&!car&&guard===owner&&!me&&guard?.jz?.trip&&hypot(person.x-player.x,person.z-player.z)<100)personMesh(person)
 }
 function stepTrip(q,dt){
  const f=friend(q.id),i=FRIENDS.indexOf(f)+1;
  if(!marker&&!route(q))return '场地暂停 · 点此重新导航';
  const c=vehicle||player,d=hypot(c.x-q.x,c.z-q.z);
  if(!person)person={styleId:'rider:'+i,jobStyle:6,id:i,variant:i,palette:[0,0x4986ed,0xe46849,0x85b448][i],skin:0xffcc9b,hair:0x241d22,pants:0x26384a,step:0,tilt:0,speed:0,swim:false,wave:1,x:q.stage==='meet'?q.x:c.x+1,y:q.stage==='meet'?q.y:c.y,z:q.stage==='meet'?q.z:c.z,a:0};
  const n=person;
  if(q.stage==='meet'){
   n.a=atan2(c.x-n.x,c.z-n.z);
   const near=d<(vehicle?7:3.3)&&abs(c.y-q.y)<2.5;
   if(!near||vehicle&&abs(c.sp)>1.6)return near?'停稳接'+f.name:'接'+f.name+' · '+q.place+' '+ceil(d)+'m · 点此寻路';
   if(vehicle&&!MotorNet.driver.canCarry())return '下车接'+f.name+'或换有空座的车';
   q.stage='go';
   if(!route(q)){q.stage='meet';return '场地暂不可用，稍后再约'}
   toast(f.name+'到了！一起去'+outings[q.act][1],2.5);saveSoon();sfx('chime');return '已会合 · '+marker.short
  }
  if(car!==vehicle||car&&car.motorPeople!==passengers)detach();
  if(vehicle&&!car&&MotorNet.driver.canCarry()&&!MotorNet.driver.job){
   MotorNet.driver.passenger(vehicle,i);car=vehicle;passengers=car.motorPeople
  }
  if(vehicle&&!car&&q.act!=='rowing')return '请换有空座的车或下车，等'+f.name+'一起走';
  if(!car){
   const dx=c.x+cos(c.a)*1.12-n.x,dz=c.z+sin(c.a)*1.12-n.z,gap=hypot(dx,dz);
   const move=gap>8?1:min(1,dt*6/max(.01,gap));
   n.wave=0;n.speed=gap>.22?3:0;n.step+=dt*n.speed*3;n.a=atan2(dx,dz);
   n.x+=dx*move;n.z+=dz*move;n.y=c.y
  }
  const label=f.name+' · '+outings[q.act][1];
  const near=d<(q.act==='parkRides'?95:48)||(q.act==='rowing'&&q.stage==='play'&&vehicle?.parkId);
  if(!near&&q.stage==='play')q.stage='go';
  if(near&&q.stage==='go'){q.stage='play';saveSoon();toast(f.name+'：到了！'+outings[q.act][3],3)}
  return near?label+' · '+outings[q.act][3]:label+' '+ceil(d)+'m'+(parkRide(q)?' · 点此坐专线':' · 点此寻路')
 }
 function hud(text,ringing){
  if(!banner){
   banner=document.createElement('button');banner.id='jzTrip';banner.type='button';
   banner.onclick=()=>{if(guard===owner&&!gate)navigate()};
   document.body.appendChild(banner)
  }
  $('quickCity')?.classList.add('jzGuiding');$('quickCity')?.classList.toggle('jzRing',ringing);
  banner.hidden=false;banner.classList.toggle('incoming',ringing);
  $('onMobile')?.classList.toggle('jzRing',ringing);
  if(auto)text='寻路中 · 点此停止　'+ceil(blip(player,auto))+'m';
  else if(!ringing&&guard.jz.trip?.stage!=='play'&&!parkRide(guard.jz.trip)&&(guard.jz.trip||!guard.jz.worked&&!hasHome(guard)&&!guard.jz.rent.arrears))text='➤ '+text;
  if(text!==banner.textContent)banner.textContent=text
 }
 function ring(g,force){
  if(calling||me||!g||g.jz?.trip)return false;
  const s=ensure(g),hr=inGameTime(),day=s.rent.day;
  if(!force&&(hr<8||hr>=20))return false;
  if(FRIENDS.filter(f=>s.fr[f.id].lastDay===day).length>=2)return false;
  for(let j=0;j<names.length;j++){
   const index=((s.cursor||0)+j)%names.length,k=names[index],o=s.fr[byAct(k).id];
   if(o.lastDay>=0&&day-o.lastDay<2||o.met===day||o.quiet>day)continue;
   calling=k;ringAge=0;o.lastDay=day;s.cursor=(index+1)%names.length;
   s.incoming=k;saveSoon();sfx('chime');return true
  }
  return false
 }
 function parkRide(q){
  return q?.stage==='go'&&(q.act==='parkRides'||q.act==='rowing')
 }
 function meeting(el,g,s,f,k){
    const q=s.trip;
    el.querySelector('.jzCallBody').innerHTML='<b>已约好 · '+esc(outings[k][1])+'</b><p class="jzCallLine">先到'+esc(q.place)+'接'+esc(f.name)+'</p>';
    el.querySelector('.jzCallBtns').innerHTML='<button id="jzLater">自己去</button><button class="jzPrimary" id="jzRoute">自动寻路</button>';
    el.querySelector('#jzLater').onclick=close;
    el.querySelector('#jzRoute').onclick=()=>{close();if(guard===g&&s.trip===q)navigate()}
 }
 function inviteMenu(g,s,selected){
  const o=FRIENDS.find(x=>x.id===selected);
  const why=f=>s.trip?'先完成当前邀约':s.fr[f.id].met===s.rent.day?'今天已经见过了':s.fr[f.id].quiet>s.rent.day?'朋友想休息几天':inGameTime()<8||inGameTime()>=21?'请在 08:00–21:00 联系':'';
  const body=o?'<div class="jzContacts"><b>'+o.name+' · '+o.who+'</b><p>'+(why(o)||'今天一起玩什么？')+'</p>'+
    names.filter(k=>byAct(k)===o).map(k=>'<button class="onBtn primary jzDial" data-invite="'+k+'" '+(why(o)?'disabled':'')+'>约'+o.name+' · '+outings[k][1]+'</button>').join('')+'</div>':
   '<div class="jzContacts"><small>08:00–21:00 · 约好后先去接人</small>'+
    FRIENDS.map(f=>'<button class="onBtn jzDial" data-friend="'+f.id+'"><b>'+f.name+'</b><small>'+(why(f)||names.filter(k=>byAct(k)===f).map(k=>outings[k][1]).join(' · '))+'</small></button>').join('')+'</div>';
  const el=phone(o?'联系'+o.name:'约朋友',body,o?()=>contacts(true):null);
  el.scrollTop=0;
  el.onclick=e=>{
   const b=e.target.closest('button');if(!b||guard!==g)return;
   if(b.dataset.friend)return inviteMenu(g,s,b.dataset.friend);
   if(b.dataset.invite)inviteOut(g,s,b.dataset.invite)
  }
 }
 function inviteOut(g,s,k){
  const f=byAct(k);
  if(calling)return contacts();
  if(!f||!accept(g,k))return phoneToast('暂时无法赴约，请检查时间和当前邀约');
  const el=phone('已接通 · '+f.name,'<section class="jz jzCall"><div class="jzCallBody"></div><div class="jzCallBtns"></div></section>');
  meeting(el,g,s,f,k);
  el.querySelector('.jzCallBody').insertAdjacentHTML('afterbegin','<div class="jzCallTop"><span class="jzCallAvatar">'+avatar(FRIENDS.indexOf(f)+1)+'</span><b>'+f.name+'</b></div><p>「'+esc(outings[k][2])+'」</p>')
 }
 function contacts(outgoing=false){
  const g=guard;if(!g||me||g.zombie)return;
  const s=ensure(g),q=s.trip,k=calling,f=byAct(k);
  if(k==='alarm'){
   const el=incomingCall('幺妹来电',{...friend('yao'),act:'深夜来电',line:'你在家吗？楼下有个东西，比路灯还高……'});
   el.onclick=e=>{
    if(!e.target.closest('button')||guard!==g||calling!==k)return;
    calling='';delete s.incoming;hide();close();
    pushNews(g,'深夜有市民在公寓附近听见巨响，巡逻队已赶往现场。');
    toast(e.target.closest('#jzTake')?'幺妹：别下来！我先躲到……〔通话中断〕':'幺妹留了言：我躲好了，别担心。',4);saveSoon()
   };return
  }
  if(f){
   const el=incomingCall('朋友来电',{...f,act:outings[k][1],line:(s.fr[f.id].quiet?'最近咋了？':'')+outings[k][2]});
   const respond=how=>{
    if(guard!==g||calling!==k)return close();
    if(how==='take'&&!accept(g,k))return phoneToast('暂时不能赴约');
    if(how!=='take')toast(reply(g,f.id,how).text,2);
    calling='';delete s.incoming;saveSoon();hide();
    if(how!=='take')return close();
    meeting(el,g,s,f,k)
   };
   el.querySelector('#jzTake').onclick=()=>respond('take');
   el.querySelector('#jzHang').onclick=()=>respond('hang');
   el.querySelector('#jzSms').onclick=()=>respond('sms');return
  }
  if(outgoing===true&&!q)return inviteMenu(g,s);
  const el=phone('京州生活',
   (q?'<div class="onCard jzInvite"><b>约会进行中 · '+friend(q.id).name+'约你'+outings[q.act][1]+'</b><p>'+(q.stage==='meet'?'先去'+esc(q.place)+'接人':outings[q.act][3])+'</p>'+(q.stage==='meet'?'<button class="onBtn primary" data-life="walk">自动寻路接人</button>':'')+(parkRide(q)?'<button class="onBtn primary" data-life="park">和幺妹一起坐公园专线</button>':'')+'<button class="onBtn" data-life="map">查看路线</button> '+(q.stage==='play'&&q.act==='race'?'<button class="onBtn primary" data-life="race">开始赛车</button>':'')+'<button class="onBtn" data-life="cancel">取消邀约</button></div>':'<button class="onBtn primary jzDial" data-life="invite">联系朋友 · 发起邀约</button>')+
   '<div class="onCard"><b>'+esc(goal(g))+'</b><p>名声 '+(s.fame||0)+' / 100 · '+(hasHome(g)||s.settled?'已安家':brief(s,Mahjong.money(g)))+'</p><button class="onBtn primary" data-life="earn">赚钱计划 · 看差额</button> <button class="onBtn" data-life="house">租约与房产</button><p>08:00–21:00 发起邀约 · 接受后可跨天完成</p></div>'+
   FRIENDS.map(o=>'<div class="onCard"><b>'+o.name+'　'+s.fr[o.id].h+'/5 心</b><p>'+o.who+'</p>'+names.filter(a=>byAct(a)===o).map(a=>'<button class="onBtn" data-invite="'+a+'" '+(q||s.fr[o.id].met===s.rent.day||s.fr[o.id].quiet>s.rent.day||inGameTime()>=21||inGameTime()<8?'disabled':'')+'>'+outings[a][1]+'</button>').join(' ')+perk(g,o)+'</div>').join(''));
  el.scrollTop=0;
  el.onclick=e=>{
   const b=e.target.closest('button');if(!b||g!==guard)return;
   const a=b.dataset.life;
   if(a==='invite')return contacts(true);
   if(a==='walk'){close();if(s.trip===q)navigate();return}
   if(a==='earn')return earnings(g);
   if(a==='job')return commute();
   if(a==='house')return homeList(false);
   if(a==='cancel'){endTrip(g);close();return}
   if(a==='park'&&parkRide(q)&&s.trip===q){
    if(vehicle||player.swim||player.stool||race||Police.active()||playing(g)||shootout||workShift?.kind)return phoneToast('请先下车，在地面结束当前活动');
    if(!route(q))return phoneToast('场地暂停开放');
    close();warpDistrict(q.venue);return
   }
   if(a==='map'&&q){if(route(q))openAtlas(marker.id);return}
   if(a==='race'&&companion('race')){close();startRace();return}
   if(a==='shift'||a==='loan')return reward(g,a);
   if(b.dataset.invite)inviteOut(g,s,b.dataset.invite)
  }
 }
 function nextDay(g){
  const s=ensure(g),cash=Mahjong.money(g);
  const wasLocked=s.rent.locked,out=rollover(g,cash);
  if(!wasLocked&&out.event==='locked')s.rent.locked=false;
  if(!hasHome(g)&&!s.settled&&dueIn(s)===1)toast('明天交租 · 请留 500 金币',3);
  if(out.event==='paid'){
   if(typeof spendSolo==='function'&&spendSolo(out.amount,'房租 · 陈叔')){}
   else g.teaChips=out.cash;
   pushNews(g,'月底，你交了 500 房租。陈叔回了两个字：收到。');
   toast('交房租 -¥'+out.amount+'　余额 ¥'+(typeof Mahjong!=='undefined'?Mahjong.money(g):out.cash),2.6)
  }else if(out.event==='arrears'||out.event==='locked'){
   if(out.event==='locked'){
    if(!wasLocked)toast('今早五点换锁 · 可在房产补交',3);
   }else{
    pushNews(g,'月底了，园区公寓 C 区这位租客还没交上房租。');
    toast('房租没交上，宽限 '+Math.max(0,GRACE-s.rent.arrears)+' 天（滞纳 +'+FINE+'）',3)
   }
  }else if(out.event==='home'){
   if(s.homes>0&&g.cityHomes.length>s.homes)pushNews(g,'一个年轻人搬出了园区公寓 C 区的出租屋，住进了自己的房子。');
   s.homes=Math.max(s.homes,g.cityHomes.length)
  }
  pushNews(g,FLAVOR[(s.rent.day+s.news.length)%FLAVOR.length]);
 }
 function tunePrice(price){
  return !me&&!inArena&&guard?.jz?.fr?.qiang?.h===5?Math.round(price*.8):price
 }
 function sleep(){
  const g=guard,s=ensure(g);
  if(s.rent.locked&&!hasHome(g)){toast('门锁了，先在房产补缴房租',2);return}
  if(!SoloClock.available()||me||playing(g)||Police.active())return;
  nextDay(g);lastHour=8;SoloClock.advance(480);
  if(s.rent.arrears>GRACE)s.rent.locked=true;
  g.energy=(g.energy||0)+1;saveSoon();
  toast(s.rent.locked?'门锁已换 · 手机房产可补缴':'早上 08:00 · 精力 +1 · '+goal(g),3);
  if(s.rent.locked){if(gate==='ask')closeSheet(true);moveTo(RENTAL.id,false)}
 }
 function aid(g){
  const s=g?.jz;
  if(!s||me||g!==owner||g.zombie||g.rushMode||inArena||s.fr.yao.h!==5||s.aid===s.rent.day||Police.active()||vehicle||race)return false;
  // Solo streets have no medical debit. Offer one free recovery each game day.
  s.aid=s.rent.day;g.hp=Math.max(1,Math.ceil(g.maxHP*.5));g.safe=4;
  toast('幺妹叫来了救护车 · 免费急救，恢复一半生命',3);
  pushNews(g,'市民及时拨打急救电话，伤者已脱险。');saveSoon();return true
 }
 function shortcut(h){
  if(guard?.jz?.fr.qiang.h!==5||me||vehicle||player.stool||Police.active()||playing(guard)||race||!h)return;
  const p=MapLanding.mark(h.x+58,h.z);
  if(!p||p.d.blocked||p.d.swim)return phoneToast('近路不通，请按地图前往');
  close();Object.assign(player,{x:p.d.a,z:p.d.b,y:p.d.feet,vy:0,vx:0,vz:0,speed:0,ground:true,fly:false,swim:false});
  viewCamera(.08);closestActors();syncUI();toast('强哥带你抄近路到了营地外围',2)
 }
 function moveTo(id,inside){
  const h=ChengduHomes.status(id);
  if(!h?.available||vehicle||race||player.swim)return false;
  const p=inside?h.home:h.entry;
  if(player.stool)standUp(true);
  Object.assign(player,{x:p.x,y:p.y,z:p.z,a:p.yaw,p:-.09,vy:0,vx:0,vz:0,speed:0,ground:true,fly:false,swim:false,depth:null});
  ChengduHomes.endTour();viewCamera(.08);closestActors();syncUI();return true
 }
 function settle(g){
  const s=ensure(g),r=s.rent;
  if(!r.arrears||hasHome(g))return;
  if(!spendSolo(owedNow(s),'补交房租 · 陈叔'))return phoneToast('余额不足，先去工作攒钱');
  r.locked=false;r.paid++;r.arrears=r.fine=0;r.due=r.day+PERIOD;
  pushNews(g,'房租结清，陈叔把备用钥匙送到了。');saveSoon();homeList(false);phoneToast('已结清，可以回家了')
 }
 function goal(g){
  const s=g.jz;
  if(s.legend)return '城市霸主 · 去看看京州新报';
  if(!hasHome(g)&&s.rent.arrears)return '先补交房租 '+owedNow(s)+' · 点开租约';
  if(!s.worked&&!hasHome(g))return '去 233乐园上班 · 每项 100 起';
  if(!FRIENDS.some(f=>s.fr[f.id].met>=0))return '接朋友，一起出去玩';
  if(!hasHome(g))return '攒钱买房 · 手机查看房源';
  if(!g.cityHomes.some(id=>['yintai','luhu'].includes(id)))return '搬进银泰或麓湖顶楼';
  if(!fleetReady(g))return '收藏五台四轮车和一台特别载具';
  if(s.fame<95||s.news.length<10)return '救人、灭火、打首领提升名声';
  if(s.camps!==63)return '挑战六处营地';
  return '和三个朋友都成为满心好友'
 }
 function fleetReady(g){
  return Object.keys(g.cityGarage||{}).filter(k=>IapCatalog.vehicle(Number(k))&&![15,16].includes(Number(k))).length>=5&&
    (!!g.emberPact||[0,1,2,3,5].some(i=>dispatchOwned(g,i)))
 }
 function crowned(g){
  const s=g.jz;
  return s.fame>=95&&s.news.length>=10&&s.camps===63&&FRIENDS.every(f=>s.fr[f.id].h===5)&&
   g.cityHomes?.some(id=>id==='yintai'||id==='luhu')&&fleetReady(g)
 }
 function celebrate(g){
  const s=g.jz;
  if(!moveTo(g.cityHomes.find(id=>id==='yintai'||id==='luhu'),true))return;
  s.legend=true;pushNews(g,'今年的城市影响力榜第一名住顶楼，老朋友挤满了一桌。');
  syncTitles(g).equipped='tycoon';saveSoon();
  openSheet('ask','<section class="jz jzRoom"><h2>城市霸主 · 顶楼的火锅</h2><p>王嬢、胖娃、幺妹、强哥和方嬢围坐在窗边。第一张房租便签还贴在冰箱上。</p><p>王嬢来电　「有个远房侄儿要来京州，能不能先住你那儿？房租五百。」</p><button class="onBtn primary" id="jzBack">给他留双筷子 · 返回街区</button></section>');
  $('jzBack').onclick=()=>closeSheet(true)
 }
 const reports={
  collapse:[0,'施工现场出现坍塌，周边道路暂时绕行。','街区楼体受损，抢修人员赶到现场。'],
  rescue:[6,'街坊伸手救人，伤者已平安。','路人及时相助，救援人员送来感谢。'],
  fire:[5,'街头火点扑灭，附近道路恢复通行。','消防队感谢热心市民，火场已经清理。'],
  boss:[8,'巨兽落败，受影响的街区开始恢复。','夜间异动平息，守卫者平安归来。'],
  hunt:[8,'营地首领落败，巡逻队传来捷报。','营地清理结束，街坊重新出门。'],
  wanted:[-5,'街头袭击引发追捕，警方已到现场。','路人受伤，巡逻车紧急出动。'],
  arrest:[-8,'警方确认嫌疑人已到案。','街口封锁解除，追捕结束。'],
  race:[2,'车手冲线，赛道记录更新。','今日车赛结束，观众在终点等候。'],
  car:[0,'车市迎来新车主，交车区排起长队。','新车驶出展厅，祝一路平安。'],
  home:[0,'园区住户搬进了自己的房子。','新业主拿到楼顶住宅钥匙。'],
  dev:[1,'233乐园研发部完成今日开发任务。','京州游戏团队提交了新版本。']
 };
 function event(k,i){
  const g=guard;if(me||!g||g.zombie||inArena||!Object.hasOwn(reports,k))return;
  const s=ensure(g),[n,a,b]=reports[k];s.fame=Math.max(0,Math.min(100,s.fame+n));
  if(k==='hunt'&&Number.isInteger(i))s.camps|=1<<i;
  if(k==='dev'){s.worked=true;s.jobDay=s.rent.day;s.jobPeriod=inGameTime()>=18?2:inGameTime()>=13?1:0;jobLeft=0;if(jobCard)jobCard.hidden=true}
  if(k==='rescue'&&!s.warned)s.warnPending=true;
  if(k==='home'){s.homes=g.cityHomes.length;if(s.homes===1)toast('搬家了！500 元便签已夹进钱包，今后不再扣租',4)}
  s.edition=(s.edition||0)+1;pushNews(g,s.edition%2?a:b);saveSoon()
 }
 function perk(g,f){
  const s=g.jz;if(s.fr[f.id].h<5)return '';
  if(f.id==='pang')return '<button class="onBtn" data-life="shift" '+(s.shift===s.rent.day?'disabled':'')+'>代班 +100</button>';
  if(f.id==='qiang')return '<button class="onBtn" data-life="loan" '+(s.loan?'disabled':'')+'>借车一次 · 改装八折</button><p>接下营地悬赏后可走近路</p>';
  return '<p>幺妹 · 每天一次免费急救</p>'
 }
 function reward(g,a){
  const s=g.jz;
  if(a==='shift'&&s.fr.pang.h===5&&s.shift!==s.rent.day&&spendSolo(-100,'胖娃代班')){
   s.shift=s.rent.day;event('dev');close();toast('胖娃替你上班 · +100',2)
  }
  if(a==='loan'&&!s.loan&&s.fr.qiang.h===5){
   if(vehicle||player.stool||player.swim||player.y>2||g.ready[0]>0)return phoneToast('下楼到路边空地再借车');
   close();deploy(0,true);
   if(vehicle){s.loan=true;saveSoon()}
  }
 }
 let jobCard=null,jobLeft=0,jobCheck=0;
 function cashGoal(g,cash){
  const s=g.jz,r=s.rent,owed=owedNow(s),gap=Math.max(0,owed-cash);
  if(!hasHome(g)&&!s.settled){
   const title=r.locked?'房门已锁':r.arrears?'欠租 · 每天加 '+FINE:dueIn(s)<=1?'今晚交租':'距交租 '+dueIn(s)+' 天';
   if(gap||r.arrears)return {title,need:owed,urgent:!!r.arrears||dueIn(s)<=2,
    hint:gap?'差 '+gap+' · 约 '+Math.ceil(gap/100)+' 班':'余额够了 · 去补缴',pay:!gap};
   if(cash<RENT+500)return {title:'房租已备齐',need:RENT+500,hint:'再攒 '+(RENT+500-cash)+' · 留足备用金'};
   const first=Math.min(...homeBook().directory.filter(h=>!h.rentOnly).map(h=>h.price));
   return {title:'首套房目标',need:first,hint:cash>=first?'余额已足够 · 看房':'还差 '+(first-cash)+' 金币'}
  }
  const target=s.savingDay===s.rent.day?s.savingTarget:cash+300;
  return {title:'今日储蓄目标',need:target,hint:cash>=target?'今日目标已达成':'再赚 '+(target-cash)+' 金币'}
 }
 function earnings(g){
  const s=g.jz,cash=Mahjong.money(g),m=cashGoal(g,cash);
  const estate=homeBook().directory.filter(h=>!h.rentOnly&&!g.cityHomes?.includes(h.id)).sort((a,b)=>a.price-b.price)[0];
  const el=phone('赚钱计划','<div class="onCard"><b>'+m.title+' · '+m.hint+'</b><p>钱包 '+money(cash)+'　目标 '+money(m.need)+'</p><progress max="'+m.need+'" value="'+Math.min(cash,m.need)+'"></progress>'+
   (!hasHome(g)&&!s.settled?'<p>每 10 天交租 500。欠租每天加 10，超过 3 天会换锁。</p>':'')+
   (m.pay?'<button class="onBtn primary" data-earn="house">补缴房租</button>':'')+'</div>'+
   '<button class="onBtn primary" data-earn="dev">去上班 · 每项 100 金币起</button><div class="onGrid"><button class="onBtn" data-earn="takeout">接外卖单</button><button class="onBtn" data-earn="jobs">接跑腿单</button><button class="onBtn" data-earn="driver">开网约车</button><button class="onBtn" data-earn="house">房产与租约</button></div>'+
   (estate?'<div class="onCard"><b>买房目标 · '+esc(estate.name)+'</b><p>'+money(estate.price)+' · '+(cash>=estate.price?'余额已足够':'还差 '+money(estate.price-cash))+'</p></div>':''));
  if(el)el.onclick=e=>{const k=e.target.closest('[data-earn]')?.dataset.earn;if(!k)return;if(k==='house')homeList(false);else appClick(k)}
 }
 function paintWork(g){
  const cash=Mahjong.money(g),m=cashGoal(g,cash);
  jobCard.classList.toggle('urgent',!!m.urgent);
  jobCard.querySelector('strong').textContent=m.title;
  jobCard.querySelector('small').textContent=m.hint+' ›';
  const bar=jobCard.querySelector('progress');bar.max=m.need;bar.value=Math.min(cash,m.need)
 }
 function dailyWork(g,s,hr,dt){
  const period=hr>=18?2:hr>=13?1:0;
  if(s.jobDay!==s.rent.day||period>(s.jobPeriod??0)){
   if(jobCard)jobCard.hidden=true;
   jobLeft=0;
   if(hr<8||hr>=21||auto||calling||vehicle||s.trip||soloUser()?.workTarget)return false;
   const cash=Mahjong.money(g);
   if(s.savingDay!==s.rent.day){s.savingDay=s.rent.day;s.savingTarget=cash+300}
   s.jobDay=s.rent.day;s.jobPeriod=period;saveSoon();
   if(period>0&&(hasHome(g)||s.settled?cash>=s.savingTarget:cash>=owedNow(s)&&!s.rent.arrears))return false;
   if(!jobCard){
    jobCard=document.createElement('section');
    jobCard.id='jzShift';
    jobCard.innerHTML='<button id="jzWorkNow"><strong></strong><small></small><progress></progress></button><button id="jzWorkLater" aria-label="稍后再说">×</button>';
    document.body.appendChild(jobCard);
    $('jzWorkLater').onclick=()=>{jobLeft=0;jobCard.hidden=true};
    $('jzWorkNow').onclick=()=>{jobLeft=0;jobCard.hidden=true;if(guard===owner&&!gate)earnings(guard)}
   }
   jobLeft=10;jobCheck=0
  }
  if(!jobCard||jobLeft<=0)return false;
  if(auto||calling||vehicle||s.trip||hr>=21||hr<8||soloUser()?.workTarget){jobCard.hidden=true;jobLeft=0;return false}
  if((jobCheck-=dt)<=0){paintWork(g);jobCheck=.5}
  jobLeft-=dt;
  jobCard.hidden=jobLeft<=0;
  return !jobCard.hidden
 }
 function tick(dt=0){
  const g=guard;
  if(!g||me||g.zombie||g.rushMode){if(owner)reset();return}
  if(g.ended){stopWalk();hide();return}
  const u=soloUser();if(!u)return;
  const browser=typeof document!=='undefined';
  if(g!==owner){reset();owner=g}
  const s=g.jz||ensure(g);
  if(first&&!gate&&!paused&&!race&&!director&&!viewer){
   first=false;
   if(browser){
    calling=s.incoming||'';
    if(!s.intro||s.hour!=null)setHour(s.hour??8);
    if(!s.rent.locked&&(!s.settled||hasHome(g))&&!Police.active()&&!s.trip)moveTo(g.cityHomes?.at(-1)||RENTAL.id,true)
   }
   if(!s.intro){s.intro=1;saveSoon();if(!hasHome(g)&&!s.rent.locked){openRoom();return}}
  }
  const hr=inGameTime();
  if(lastHour>=0&&hr<lastHour){nextDay(g);saveSoon()}
  lastHour=hr;
  if(!browser||first)return;
  if(Math.floor(hr*60)!==Math.floor((s.hour??-1)*60))s.hour=hr;
  const r=s.rent;
  if(r.arrears>GRACE&&!r.locked&&hr>=5){r.locked=true;pushNews(g,'C 区租户欠租，房东换了门锁。');saveSoon();toast('门锁已换 · 手机房产可补缴',3)}
  if(calling&&!(gate==='phone'&&document.getElementById('jzTake'))&&(calling==='alarm'?hr>=5&&hr<22:hr>=20||hr<8)){calling='';delete s.incoming;saveSoon()}
  if(s.trip&&!validDay(s.trip,r.day))endTrip(g);
  if(auto&&(vehicle||gate||paused||race||director||viewer||shootout||workShift?.kind||!u.hp||document.hidden))stopWalk();
  if(gate||paused||director||viewer||race||mutedUI||shootout||!u.hp||document.hidden||Subway.active()||Takeover.active()||RiverSport.active()){
   hide();return
  }
  if(playing(g)||Police.active()||workShift?.kind||player.stool||life.call||Workday.focused()){hide();return}
  if(dailyWork(g,s,hr,dt)){if(banner)banner.hidden=true;return}
  callClock+=dt;refresh-=dt;
  if(s.trip){
   const hint=stepTrip(s.trip,dt);
   if(refresh<=0){refresh=.2;hud(hint,false)}
   return
  }
  if(refresh>0)return;
  refresh=.25;
  if(vehicle){hide();return}
  if(!s.trip&&hr>=18&&hr<20&&s.forecast!==r.day){s.forecast=r.day;pushNews(g,'京江水位异常，夜间出行请留意。');saveSoon()}
  if(!s.legend&&crowned(g)){hide();celebrate(g);return}
  if(!auto&&!calling&&s.warnPending&&!s.warned&&hr>=22){
   s.warned=true;delete s.warnPending;calling=s.incoming='alarm';ringAge=0;saveSoon();sfx('chime')
  }
  if(!auto&&!calling&&callClock>(s.cursor==null?5:85)){callClock=0;ring(g)}
  if(calling){
   ringAge+=.25;
   if(ringAge>24){calling='';delete s.incoming;hide();saveSoon();return}
   hud(calling==='alarm'?'☎ 幺妹 · 深夜来电　接听':'☎ '+byAct(calling).name+'来电 · 约'+outings[calling][1]+'　接听',true)
  }else if(auto||callClock<5||r.arrears)hud(goal(g),false);
  else hide()
 }
 return {cashGoal,earnings,walk,get walking(){return !!auto},askHome,sleep,aid,tunePrice,shortcut,contacts,complete,finish,companion,settle,draw,reset,event,goal,accept,RENT,PERIOD,GRACE,FINE,MAX_NEWS,MAX_HEART,FRIENDS,RENTAL,ensure,restore,rollover,reply,pushNews,brief,dueIn,owedNow,hasHome,openRoom,openNews,ring,nextDay,tick};
})();
if (typeof module !== 'undefined' && module.exports) module.exports = Jingzhou;
