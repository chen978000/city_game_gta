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
  if(!s.fr||typeof s.fr!=='object')s.fr={};
  for(const f of FRIENDS){
   const o=s.fr[f.id]||(s.fr[f.id]={});
   o.h=num(o.h,0,MAX_HEART,0);
   o.lastDay=num(o.lastDay,-1,1e9,-1);
   o.met=num(o.met,-1,1e9,-1);
  }
  if(!Array.isArray(s.news))s.news=[];
  s.news=s.news.filter(n=>n&&typeof n.t==='string').slice(-MAX_NEWS).map(n=>({d:num(n.d,0,1e9,0),t:n.t}));
  s.intro=num(s.intro,0,1,0);
  s.homes=num(s.homes,0,1e9,0);
  return s;
 }
 function restore(g,data){
  if(!g||!data||typeof data!=='object')return null;
  g.jz=data;
  return ensure(g);
 }
 // 一天过去：先数日子，再决定这个月是交租、宽限，还是锁门。
 // 返回 {cash, event, amount}，事件为 '' | 'paid' | 'arrears' | 'locked' | 'home'。
 function rollover(g,cash){
  const s=ensure(g),r=s.rent;
  r.day++;
  if(hasHome(g)){s.homes=Math.max(s.homes,g.cityHomes.length);return {cash,event:'home',amount:0}}
  if(r.day<r.due)return {cash,event:'',amount:0};
  const owed=RENT+r.fine;
  if(cash>=owed){
   r.paid++;r.arrears=0;r.fine=0;r.due=r.day+PERIOD;
   return {cash:cash-owed,event:'paid',amount:owed}
  }
  r.arrears++;r.fine+=FINE;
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
  if(how==='take'){
   o.h=Math.min(MAX_HEART,o.h+1);o.met=day;
   if(typeof g.energy==='number')g.energy+=1;
   return {heart:o.h,event:'met',text:f.done}
  }
  if(how==='hang'){o.h=Math.max(0,o.h-1);return {heart:o.h,event:'hang',text:'电话挂断了。'}}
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
    '<button type="button" id="jzUp" data-jz="up" class="jzWide"><b>上楼</b><small>去 C 区出租房看看</small></button>'+
    '<button type="button" id="jzDoor" data-jz="door" class="jzPrimary"><b>门</b><small>出门</small></button>'+
   '</div><p class="jzNote" id="jzNote">'+noteLine(s,false)+'</p></section>'
 }
 function openRoom(fromPhone){
  const g=guard;if(!g)return;
  if(gate==='phone'){try{close()}catch{}}
  const s=ensure(g);
  openSheet('ask',roomHtml(s,g));
  const note=()=>{const n=$('jzNote');if(n)n.innerHTML=noteLine(s,note.open)};
  const bed=$('jzBed'),fridge=$('jzFridge'),pc=$('jzPC'),win=$('jzWin'),up=$('jzUp'),door=$('jzDoor');
  if(bed)bed.onclick=()=>{
   if(s.rent.locked)return void toast('门锁了，床不在这儿。',2.2);
   if(typeof SoloClock!=='undefined'&&SoloClock.available())SoloClock.advance(8*60);
   g.energy=(g.energy||0)+1;note.open=false;note();
   const b=$('jzBrief');if(b)b.textContent=brief(s,Mahjong.money(g));
   toast('睡到早上 08:00，精力 +1',2.2)
  };
  if(fridge)fridge.onclick=()=>{note.open=!note.open;note()};
  if(win)win.onclick=()=>{note.open=false;const n=$('jzNote');if(n)n.textContent='窗外是京江，对岸的双塔还亮着几层灯。'};
  if(pc)pc.onclick=()=>{closeSheet(true);if(typeof commute==='function')commute()};
  if(up)up.onclick=()=>{
   if(s.rent.locked)return void toast('门锁换了，先把房租补上。',2.6);
   closeSheet(true);
   if(typeof estateAction==='function')estateAction('home',RENTAL.id);
   else toast(RENTAL.name,2)
  };
  if(door)door.onclick=()=>{closeSheet(true);toast('出门。今天第 '+(s.rent.day+1)+' 天',2.2)};
 }
 function openNews(){
  const g=guard;if(!g)return;
  const s=ensure(g);
  const rows=s.news.slice().reverse();
  const html='<div class="jz jzNews"><div class="jzNewsHead"><b>京州新报</b><small>只报事，不指路</small></div>'+
   (rows.length?rows.map(n=>'<div class="jzNewsRow"><b>第 '+(n.d+1)+' 天</b><span>'+esc(n.t)+'</span></div>').join(''):'<p class="onNote">今天还没有新闻。</p>')+
   '</div>';
  phone('京州新报',html);
 }
 function callHtml(f){
  return '<section class="jz jzCall" role="dialog" aria-label="来电">'+
   '<div class="jzCallTop"><span class="jzCallAvatar"></span><b>'+esc(f.name)+'</b><small>'+esc(f.who)+'　·　约'+esc(f.act)+'</small></div>'+
   '<p class="jzCallLine">「'+esc(f.line)+'」</p>'+
   '<div class="jzCallBtns">'+
    '<button type="button" id="jzTake" class="jzPrimary">接</button>'+
    '<button type="button" id="jzSms">回短信：忙完找你</button>'+
    '<button type="button" id="jzHang">挂断</button>'+
   '</div></section>'
 }
 function ring(g,force){
  if(calling||me||!g)return false;
  const s=ensure(g),hr=inGameTime();
  if(!force&&(hr<8||hr>=20))return false;
  const day=s.rent.day;
  let today=0;
  for(const f of FRIENDS)if(s.fr[f.id].lastDay===day)today++;
  if(today>=2)return false;
  const pool=FRIENDS.filter(f=>s.fr[f.id].lastDay<day-1||force&&s.fr[f.id].lastDay!==day);
  if(!pool.length)return false;
  const f=pool[Math.floor(Math.random()*pool.length)];
  calling=f.id;s.fr[f.id].lastDay=day;
  openSheet('ask',callHtml(f));
  const finish=how=>{
   if(!calling)return;
   calling='';
   const out=reply(g,f.id,how);
   closeSheet(true);
   if(out&&how==='take'){toast(out.text,2.4);}
   else if(out)toast(out.text,1.8);
   return out
  };
  const take=$('jzTake'),sms=$('jzSms'),hang=$('jzHang');
  if(take)take.onclick=()=>{
   if(typeof SoloClock!=='undefined'&&SoloClock.available())SoloClock.advance((Math.floor(inGameTime()*60)+30)%1440);
   finish('take')
  };
  if(sms)sms.onclick=()=>finish('sms');
  if(hang)hang.onclick=()=>finish('hang');
  return true
 }
 function nextDay(g){
  const s=ensure(g),cash=Mahjong.money(g);
  const out=rollover(g,cash);
  if(out.event==='paid'){
   if(typeof spendSolo==='function'&&spendSolo(out.amount,'房租 · 陈叔')){}
   else g.teaChips=out.cash;
   pushNews(g,'月底，你交了 500 房租。陈叔回了两个字：收到。');
   toast('交房租 -¥'+out.amount+'　余额 ¥'+(typeof Mahjong!=='undefined'?Mahjong.money(g):out.cash),2.6)
  }else if(out.event==='arrears'||out.event==='locked'){
   if(out.event==='locked'){
    if(out.cash===cash&&s.rent.arrears===GRACE+1){
     pushNews(g,'园区公寓 C 区一套出租房换了锁，租客当晚在网吧待着。');
     toast('房租没交上，陈叔把 C 区的门锁换了。去网吧或车里睡吧。',3.2)
    }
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
 function tick(dt=0){
  const g=guard;
  if(!g)return;
  if(g!==owner){owner=g;lastHour=-1;callClock=0;calling='';}
  if(me)return;
  const u=typeof soloUser==='function'?soloUser():null;
  if(!u)return;
  const simple=g.jz&&g.jz.rent&&g.jz.fr;
  const s=simple?g.jz:ensure(g);
  if(!s.intro){
   if(gate||paused||race||director||viewer)return;
   s.intro=1;if(typeof saveSoon==='function')saveSoon();
   openRoom();return
  }
  const hr=inGameTime();
  if(lastHour>=0&&hr<lastHour-12){lastHour=hr;nextDay(g)}
  else lastHour=hr;
  // 朋友的电话只在白天打来，同一天最多两通。
  callClock+=dt;
  if(callClock>150&&!gate&&!paused&&!race&&!director&&!viewer&&!vehicle){
   callClock=0;ring(g)
  }
 }
 return {RENT,PERIOD,GRACE,FINE,MAX_NEWS,MAX_HEART,FRIENDS,RENTAL,ensure,restore,rollover,reply,pushNews,brief,dueIn,owedNow,hasHome,openRoom,openNews,ring,nextDay,tick};
})();
if (typeof module !== 'undefined' && module.exports) module.exports = Jingzhou;
