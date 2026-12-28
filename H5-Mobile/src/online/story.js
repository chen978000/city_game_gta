// One ledger per run, shared with F2. Only settled actions advance a chapter.
const books=['白手起家','城市生活','速度激情','守护蓉城','城市传奇'];
const objectives={
 walk:['街头漫步','步行移动，跳过传送和飞行距离。','m'],
 drive:['驾驶','驾驶街头车辆，连续或分段行驶。','m'],
 sell:['电话销售','拨打名单里的号码，等待通话结算。','通'],
 gun:['武器商城','用金币购买任意武器，试用不计。','件'],
 mob:['街区挑战','清理街区异兽，已在战斗时继续迎战。','只'],
 boss:['首领战','击败挑战首领，完成过的首领战计入进度。','次'],
 box:['首领箱','击败挑战首领，点击金色按钮寻路领取。','箱'],
 vest:['护甲商店','购买任意护甲，已购护甲也计入。','件'],
 courier:['蓉城跑腿','接单后沿地图路线取送包裹。','单'],
 takeout:['送外卖','接单后取餐并送达，可领取配送车。','单'],
 driver:['网约车','开车接到乘客，送达目的地并结算。','单'],
 hunt:['首领悬赏','在世界 Boss 选择营地，抵达后击败目标。','次'],
 race:['城市计时赛','任选一条城市路线，依次通过检查点并冲线。','场'],
 car:['载具商城','购买任意车型，已购车辆计入，试驾不计。','辆'],
 tune:['车辆改装','驾驶车辆进入改装店，付费更换任意配件。','次'],
 home:['买房','购置一处住宅，可优先选择低价房源。','套'],
 heavy:['重火力','购买星落迫击炮或更高档武器，试用不计。','件'],
 site:['地标导航','跟随地图标记，抵达软件园 D4 起点附近。','处']
};
const storyLines=[
 '下车时你只剩一百金币，先走一圈熟悉街道。','街坊递来一张名单，第一份工作从电话里开始。','街角传来警报，给自己挑件趁手的装备。','异兽冲进街区，先替邻居清出一条路。','路口重新通车，去试试城里的路。','接头人约你在软件园 D4 碰面。','骑手临时缺人，有份热饭正等着出发。','前线传来消息，护甲能替你挡下一击。','警报再次响起，这次盯上街区的是首领。','战场上留下金箱，把战利品带回来。',
 '昨天的客户又介绍了两位朋友。','一封急信要赶在收件人离开前送到。','午餐订单挤满了取餐台。','新客人都住得远，先摸熟沿途路况。','第一位乘客正在路边等你。','两份包裹分头发出，收件人都在催。','跑完外勤，把积下的电话打完。','忙碌的餐厅还缺一名骑手。','老乘客把你的号码推荐给了朋友。','有人在城外看见巨兽，悬赏已经贴出。',
 '城里的车手邀请你参加计时赛。','赛后技师建议你多跑些里程。','总借街坊的车不方便，该有自己的车了。','先靠接送乘客攒一笔改装费。','修车师傅给你留了一个工位。','改完车，回到赛道找找手感。','下场赛前，车队安排了一次耐力训练。','比赛经费还差一点，快递站有活干。','计时员正在等你交出两份成绩。','再完成三场比赛，为车队赢得口碑。',
 '比赛刚结束，街区就拉响了警报。','守卫们需要有人接手运送任务。','悬赏板上出现了巨兽的行踪。','前线封路之前，先把乘客送到目的地。','怪群已经靠近人群，守住路口。','重型掩体挡住了去路，需要更强的火力。','后方餐厅需要骑手帮忙送餐。','两处营地接连发出求助。','异兽重新集结，务必守住街道。','守卫队请你清除剩下的悬赏目标。',
 '回到最初的 D4，看看这一路走了多远。','巡逻队需要一位熟悉全城的司机。','街区恢复通商，积压的货物终于能送了。','车队为你留了两个参赛名额。','奔波了这么久，该在蓉城安个家了。','老街坊约你再跑几趟车。','怪群卷土重来，这是最后一道防线。','三份悬赏指向同一场危机。','决战前，车队邀你最后一次登场。','追查到最后，天龙终于现身。'
];
const streetChapters=[
 ['初到蓉城','walk',50,50],['第一桶金','sell',1,150],['防身装备','gun',1,200],['初次战斗','mob',3,200],['自由出行','drive',500,250],
 ['城市探索','site',1,250],['外卖骑手','takeout',1,300],['全副武装','vest',1,350],['守卫街区','boss',1,500],['初露锋芒','box',1,750],
 ['老客户','sell',2,400],['街角来信','courier',1,500],['午餐高峰','takeout',2,600],['穿街走巷','drive',800,700],['夜班司机','driver',1,800],
 ['跨区急件','courier',2,800],['深夜来电','sell',3,900],['风雨送餐','takeout',2,1000],['接送专家','driver',2,1100],['悬赏初战','hunt',1,1200],
 ['试跑赛道','race',1,600],['磨合里程','drive',1200,800],['首辆座驾','car',1,1000],['城市穿梭','driver',2,1200],['专属改装','tune',1,1400],
 ['重回赛道','race',1,1600],['长途奔袭','drive',2000,1800],['极速快递','courier',3,2000],['双赛连捷','race',2,2200],['速度之王','race',3,2400],
 ['警报再响','mob',5,1200],['前线运送','courier',2,1600],['营地侦察','hunt',1,2000],['疏散街坊','driver',2,2400],['清剿异兽','mob',10,2800],
 ['重装上阵','heavy',1,3200],['守卫补给','takeout',3,3600],['双营追击','hunt',2,4000],['坚守街区','mob',15,4400],['悬赏猎手','hunt',2,4800],
 ['英雄归来','site',1,2400],['城际驰援','drive',3000,3200],['运输骨干','courier',3,4000],['街头冠军','race',2,4800],['安家蓉城','home',1,5600],
 ['夜间专线','driver',3,6400],['最后防线','mob',20,7200],['全城追击','hunt',3,8000],['巅峰对决','race',3,8800],['蓉城传奇','final',1,9600]
];
objectives.final=['天龙悬赏','在世界 Boss 选择第六处天龙营地，击败天龙。','次'];
const siegeChapters=[
 ['空手突围','kill',1,200,'用拳头或震退击败一只丧尸。随后可在暂停菜单购买手枪。'],
 ['稳住阵线','kill',5,800,'再击败五只丧尸，攒钱升级火力。'],
 ['保卫安全屋','kill',15,2500,'再击败十五只丧尸。进入安全屋可继续改装。']
];
function storyState(g){
 const ledger=g.mainLedger??={};
 return ledger[g.zombie?'siege':'city']??={i:0,n:0,bought:false}
}
let rewardTimer,lastG=null,lx=0,lz=0;
function storyTravel(g,dt){
 const c=vehicle||player,x=c.x,z=c.z;
 if(lastG===g&&!g.zombie&&!gate&&!paused&&!player.fly&&!race){
   const type=streetChapters[g.mainLedger.city?.i||0]?.[1];
   const d=hypot(x-lx,z-lz);
   if(type==='site'&&blip(c,courtStart)<12)storyEvent('site');
   if(d>.001&&d<min(18,dt*(vehicle?180:16)+.6)&&type===(vehicle?'drive':'walk')&&!player.skate&&!player.swim)storyEvent(type,d)
 }
 lastG=g;lx=x;lz=z
}
function storyEvent(kind,qty=1){
 const g=guard;
 if(me||inArena||!g||g.awaitStart||g.ended)return;
 const s=storyState(g),list=g.zombie?siegeChapters:streetChapters;
 if((kind==='drive'||kind==='walk')&&list[s.i]?.[1]===kind&&s.n+qty<list[s.i][2]){s.n+=qty;return}
 const history=s.history??={};
 if(['boss','box','vest','tune'].includes(kind)){history[kind]=true;saveSoon()}
 if(g.zombie&&kind!=='kill')return;
 const held=k=>g.unlocked[k]&&!g.leases?.[k];
 function owned(type){
   if(type==='gun')return Object.keys(soloGuns).some(held);
   if(type==='heavy')return ['shell','orbit','rift','nova'].some(held);
   if(type==='car')return Object.keys(g.cityGarage).length>0;
   if(type==='home')return !!g.cityHomes.length;
   return !!history[type]
 }
 if(list[s.i]?.[1]===kind)s.n+=qty;
 else if(!list[s.i]||!owned(list[s.i][1]))return;
 let reward=0;
 while(s.i<list.length){
   const [name,type,count,amount]=list[s.i];
   if((s.n<count&&!owned(type))||!spendSolo(-amount,'主线 · '+name))break;
   reward+=amount;s.i++;s.n=0
 }
 if(reward){
   if(!g.zombie&&s.i>=10)s.title='街区新人';
   const banner=$('chapterReward');
   banner.textContent='★ 主线完成　+'+reward+' 金币 · '+(list[s.i]?.[0]||'全部完成');
   banner.hidden=false;
   if(banner.animate)banner.animate([{opacity:0,transform:'translateY(10px)'},{opacity:1,transform:'translateY(0)'}],{duration:220});
   clearTimeout(rewardTimer);rewardTimer=setTimeout(()=>banner.hidden=true,3000);
   saveSoon()
 }else if(kind!=='walk'&&kind!=='drive')saveSoon()
}
function goChapter(type){
 const g=guard;
 if(type==='gun'||type==='vest'||type==='heavy')return market(type==='vest'?'vest':'gun',type==='heavy'?'重火力':'全部');
 if(type==='car')return market('car');
 if(type==='home')return homeList(true);
 if(type==='site')return locate(courtStart,'软件园 D4 · 主线地标');
 if(type==='walk'||type==='drive'){resumeGame();return toast(type==='walk'?'步行探索街区':'靠近街边车辆上车驾驶')}
 if(type==='tune')return MotorNet.open('service');
 if(['box','boss','mob'].includes(type)){
   resumeGame();
   if(guard.rushMode&&type!=='mob')toggleRampage();
   if(guard.phase==='loot')return CrownWalk.toggle();
   if(guard.phase==='ready')acceptChallenge();
   return
 }
 if(g.phase==='loot'){resumeGame();return CrownWalk.toggle()}
 if(playing(g)){
   if(g.phase==='infinite')breakEndless();
   else{resumeGame();return toast('完成当前挑战并领取金箱后可接单')}
 }
 if(type==='race'){resumeGame();return startRace()}
 if(soloUser()?.workTarget)return soloRoute();
 soloWork(({courier:'jobs',takeout:'takeout',sell:'sell',driver:'driver',hunt:'boss',final:'boss'})[type])
}
function storyMenu(index,filter=false){
 const g=guard,u=soloUser();
 if(!u||me||inArena)return;
 const s=storyState(g),z=g.zombie,list=z?siegeChapters:streetChapters;
 const at=index??min(s.i,list.length-1),part=floor(at/10);
 const [title,type,count,amount,info]=list[at],done=at<s.i,locked=at>s.i;
 const detail=z?info:storyLines[at]+'<br>'+objectives[type][1]+' 目标 '+count+objectives[type][2];
 const status=i=>i<s.i?'已到账':i===s.i?'进行中　'+floor(s.n)+' / '+list[i][2]:'完成前章解锁';
 const tabs=(z?['尸潮突围']:books).map((name,j)=>{
   const rows=list.slice(j*10,j*10+10);
   return '<button data-ch="'+j*10+'" class="'+(part===j?'chosen':'')+'">第 '+(j+1)+' 部 · '+name+'　'+clamp(s.i-j*10,0,rows.length)+'/'+rows.length+'<small>共 '+rows.reduce((v,a)=>v+a[3],0).toLocaleString()+' 金币</small></button>'
 }).join('');
 const rows=list.map(([name,,,cash],i)=>filter&&s.i!==i||!filter&&floor(i/10)!==part?'':'<button class="'+(i===at?'chosen ':'')+(i>s.i?'future':'')+'" data-ch="'+i+'"><strong>'+(i<s.i?'✓ ':i===s.i?'⚑ ':'◇ ')+'第 '+(i%10+1)+' 章 · '+name+'</strong><b>＋'+cash+'</b><small>'+status(i)+'</small></button>').join('');
 openSheet('pause','<section class="storyBoard"><header><button data-back>‹</button>任务<button data-all class="'+(!filter?'gold':'')+'">★ 主线</button><button data-liveonly '+(s.i===list.length?'disabled':'')+' class="'+(filter?'gold':'')+'">进行中</button><b>金币　'+u.cash.toLocaleString()+'</b></header><nav>'+tabs+'</nav><main>'+rows+'</main><aside><strong>第 '+(at%10+1)+' 章 · '+title+'</strong><small>'+status(at)+'</small><p>'+detail+'</p><b>奖励　＋'+amount+' 金币</b><small>完成自动入账 · '+(s.title||'本机存档')+'</small><button class="gold" data-start>'+(locked||done?s.i===list.length?'返回游戏':'查看当前任务':z?'继续战斗':'前往'+objectives[type][0])+'</button></aside></section>');
 $('sheet').classList.add('storyOpen');
 const root=$('sheet').querySelector('.storyBoard');
 root.querySelector('nav .chosen')?.scrollIntoView({inline:'nearest',block:'nearest'});
 root.querySelector('main .chosen')?.scrollIntoView({block:'nearest'});
 root.onclick=e=>{
   const b=e.target.closest('button');if(!b)return;
   if(b.hasAttribute('data-back'))return z?zombieOpenMenu('main'):openMenu();
   if(b.hasAttribute('data-all'))return storyMenu();
   if(b.hasAttribute('data-liveonly'))return storyMenu(s.i,true);
   if(b.dataset.ch!==undefined)return storyMenu(+b.dataset.ch);
   if(!b.hasAttribute('data-start'))return;
   if((done||locked)&&s.i<list.length)return storyMenu();
   if(z)return zombieResume();
   if(done)return resumeGame();
   goChapter(type)
 }
}
