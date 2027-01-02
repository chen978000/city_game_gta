// Solo desk simulation. Only ids, outcomes and real deadlines go into the career save.
const GameStudio=(()=>{
 const catalog=[
  ['校园模拟器','🎓','给学生安排一天的课，下课后让他们自己选社团。','教学楼布局 学生课表 食堂抢饭 老师追捕 篮球联赛 同学交友 神秘地下室 校车接送 宿舍生活 校园运动会'],
  ['丧尸末日','🧟','让玩家能在尸潮里救出最后一名队友。','避难所 尸潮寻路 武器后坐力 巨型暴君 队友救援 物资补给 夜间视野 街垒建造 装甲车 撤离倒计时'],
  ['极速飞车','🏁','做一场最后一个弯还能反超的街头赛。','城市赛道 漂移手感 氮气加速 雨天抓地 排位赛 车库改装 对手驾驶 碰撞反馈 计时系统 赛后回放'],
  ['天龙传说','🐉','从山谷起飞，带玩家穿过云海。','龙巢地形 孵化系统 飞行操控 云海秘境 龙焰技能 空中追逐 飞龙降落 坐骑养成 龙族剧情 天宫挑战'],
  ['方块世界','🧱','让玩家用第一晚采到的材料盖出小屋。','地形生成 采矿掉落 合成台 方块放置 生存温度 光照系统 水流模拟 村民交易 隐藏洞穴 城堡蓝图'],
  ['疯狂游乐场','🎡','让游客从进园到坐完过山车都玩得开心。','过山车 摩天轮 排队系统 旋转木马 鬼屋探险 门票系统 海盗船 游客心情 烟花表演 园区导览'],
  ['火锅店大亨','🍲','从两张桌子开张，撑过晚饭高峰。','门店装修 汤底配方 食材进货 顾客点菜 服务员招聘 自动上菜 结账收银 外卖接单 分店管理 节日套餐'],
  ['机甲战争','🤖','把重装机甲的重量感做进每一次落地。','机甲骨架 变身动画 激光炮 喷射背包 护盾模块 战场废墟 武器锁定 驾驶舱 组队战斗 巨型首领'],
  ['宠物进化','🐶','让玩家从第一只宠物开始组建探险队。','宠物捕捉 属性成长 喂食互动 野外探索 进化形态 宠物对战 稀有孵化 宠物小屋 跟随动作 伙伴远征'],
  ['荒岛求生','🏝','先解决饮水，再造一艘能出海的木筏。','岛屿生成 淡水采集 钓鱼生火 简易营地 天气变化 野兽追踪 木筏建造 藏宝地图 信号发射 海上救援'],
  ['都市人生','🏙','让第一笔工资真正改变玩家的城市生活。','公寓租赁 工作招聘 好友邀约 地铁通勤 房产交易 城市新闻 商场购物 餐厅聚会 街头表演 创业经营'],
  ['开放世界大冒险','🚓','设计一场能开车、换船、再上天的追逐。','街区地图 载具驾驶 通缉等级 警车追捕 海上逃脱 飞机起降 武器切换 分支剧情 城市破坏 自由探索']
 ].map(([name,icon,brief,tasks])=>({name,icon,brief,tasks:tasks.split(' ')}));
 // Each report is tied to the feature being checked out. A second test
 // pass may instead expose a cross-cutting regression on low-end devices.
 const checks=[
  '校长被拦在自己办公室外|体育课连续一个月被占用|全校冲进食堂，帧率跌到 3 帧|班主任跑得比校车还快|篮球穿过篮板|好友申请发给了自己|地下室的门只能进不能出|校车没等学生上车就开走了|宿舍熄灯后找不到床|接力棒传给了对手',
  '避难所里刷出丧尸|尸群挤在同一条巷子|开枪时瞄准镜倒转|暴君卡在出生点|救出队友后任务没结束|空投落进墙内|夜视镜关不掉|丧尸穿过水泥墙|装甲车坐不下队友|撤离车提前开走',
  '赛道起点和终点重合|漂移后轮胎陷入路面|氮气可以无限叠加|雨天刹车距离变短|倒车过线也能夺冠|换轮胎后车身消失|对手逆行|撞墙反而加速|冲线后计时没停|回放生成几百辆车',
  '龙巢被山体挡住|幼龙破壳后变回蛋|拉升时飞龙俯冲|云层挡住航线|龙焰烧到自己|追逐目标飞出地图|飞龙落不了地|喂食后等级归零|龙王的台词重复播放|天宫入口传送回原地',
  '出生点悬在空中|挖矿不掉矿石|合成失败却扣掉材料|玩家卡进方块|靠近篝火反而降温|光线穿过石墙|一桶水淹了半张地图|村民拒绝收金币|洞穴里能看到太阳|城堡图纸少了一层',
  '过山车在弯道脱轨|摩天轮停在最高处|排到队首又回到队尾|游客坐反了木马|鬼屋出口没有开启|一人买票全家入场|海盗船摆过头了|游客边哭边打五星|烟花一放就卡顿|导览把游客带进员工区',
  '桌子堵住门口|微辣被识别成特辣|蔬菜被送进冷冻库|点单后菜单清空|服务员第一天就退休|服务员端锅穿墙|客人吃完不付钱|外卖送回自家门口|分店重复记账|套餐里只有筷子',
  '机甲左右手接反|变身后驾驶舱倒转|激光穿过掩体|喷射背包无法停机|护盾挡住自己的炮|废墟碰撞范围过大|武器锁定队友|仪表读数左右颠倒|队友看不到信号|首领第二阶段不掉血',
  '捕捉球弹回背包|升级后攻击力变低|喂食后更饿|探险队在入口打转|进化后等级清零|对战结束仍在扣血|孵出两只相同宠物|宠物小屋没有出口|宠物跟随时钻进地下|远征结束不肯回来',
  '小岛生成在水下|喝水后更渴|鱼竿钓到自己|帐篷搭在树上|暴雨时海面掉帧|野兽绕着火堆打转|木筏驶到沙滩上|宝藏标记偏移|发射器只收到自己的信号|救援船没停靠',
  '租金重复扣款|面试安排在凌晨|朋友来电没有声音|地铁停在隧道中间|房钥匙打不开门|新闻提前报道明天的事|购物车总价错误|聚餐少了一把椅子|演出结束掌声不停|店员把老板当顾客',
  '切换街区时短暂白屏|汽车撞墙后飞上天|逃脱后通缉还在|警车绕着路口转圈|巡逻艇冲上沙滩|飞机起飞后不能降落|换武器后弹匣清空|两条分支同时触发|拆掉墙后仍被挡住|剧情结束不能自由行动'
 ].map(row=>row.split('|'));
 const reports=['低配手机帧率跌至 18 帧','退出重进后进度丢失','快速连点会重复触发','横屏时提示挡住了操作区'];
 function issue(j){return j.bug===4?checks[j.id][j.task]:reports[j.bug]}
 const agents=['Codex','Claude Code','双 AI 协作'];
 const ranks=['实习生','初级开发','中级开发','高级开发','技术主管','项目经理','游戏制作人','工作室负责人'];
 const level=s=>Math.min(7,Math.floor(s.jobs/4));
 const empty=()=>({done:0,jobs:0,income:0,quality:60,heat:45,speed:65});
 const progress=p=>10*(p.done.toString(2).split('1').length-1);
 const valid=(n,max)=>Number.isSafeInteger(n)&&n>=0&&n<=max;
 function restore(data){
  const s={selected:valid(data?.selected,11)?data.selected:0,jobs:0,income:0,projects:{},job:null};
  for(let i=0;i<catalog.length;i++){
   const old=data?.projects?.[i];if(!old)continue;
   const p=empty();
   for(const k of Object.keys(p))if(valid(old[k],k==='done'?1023:['jobs','income'].includes(k)?1e9:100))p[k]=old[k];
   if(valid(old.downloads,1e9)&&old.downloads&&progress(p)>=60)p.downloads=old.downloads;
   s.projects[i]=p;s.jobs+=p.jobs;s.income+=p.income
  }
  const j=data?.job;
  if(j&&valid(j.id,11)&&valid(j.task,9)&&valid(j.agent,level(s)>=2?2:1)&&valid(j.bug,4)&&valid(j.start,1e14)){
   const p=s.projects[j.id]||empty();
   if(p.downloads||!(p.done&(1<<j.task)))s.job={id:j.id,task:j.task,agent:j.agent,bug:j.bug,start:j.start,member:j.member===true&&j.agent<2,ad:j.ad===true&&valid(j.fix,2),plan:valid(j.plan,2)?j.plan:null,fix:valid(j.fix,2)?j.fix:null}
  }
  return s
 }
 const stats=(s,id)=>s.projects[id]||empty();
 const isUpdate=(p,t)=>!!(p.done&(1<<t));
 const design=t=>t%2===0;
 function quote(t,a,member=false){
  const fit=a===2||a===+design(t);
  const duration=30+t*3+(fit?0:10);
  return {seconds:member&&a<2?Math.ceil(duration/1.5):duration,base:100+t*5,fit}
 }
 function remaining(j,now){return Math.max(0,Math.min(quote(j.task,j.agent,j.member).seconds,quote(j.task,j.agent,j.member).seconds-Math.floor((now-j.start)/1000)))}
 function start(s,id,task,agent,now,plan=null,member=false){
  const p=stats(s,id);
  if(s.job||(plan!==null&&!valid(plan,2))||!valid(id,11)||!valid(task,9)||!valid(agent,level(s)>=2?2:1)||(!p.downloads&&isUpdate(p,task)))return false;
  s.selected=id;s.job={id,task,agent,plan,member:!!member&&agent<2,ad:false,fix:null,bug:Math.random()<.65?4:Math.floor(Math.random()*4),start:now};return true
 }
 const fixes=['修复并补回归测试','保留为可选彩蛋','简化效果，优先稳帧'];
 function wage(j,choice,double=false){
  const {id,task,agent,bug}=j,q=quote(task,agent);
  const lunch=id===0&&task===2&&j.plan!=null;
  const preferred=lunch?j.plan:(bug===0||/帧|卡顿/.test(issue(j))?2:0);
  const bonus=(j.member&&agent===0?10:0)+(q.fit?15:0)+(agent===2?10:0)+(choice===preferred?25:choice===1?10:5);
  const multiplier=double||j.ad?2:1;
  return {base:q.base,bonus,multiplier,amount:q.base*multiplier+bonus}
 }
 function finish(s,choice,now,pay,double=false){
  const j=s.job;if(!j||remaining(j,now)||!valid(choice,2))return;
  const {id,task,agent}=j,p=stats(s,id),salary=wage(j,choice,double),{amount}=salary;
  if(!pay(amount))return;
  const limit=x=>Math.min(100,Math.max(0,x));
  p.quality=limit(p.quality+(j.plan===1?2:0)+[7,-3,2][choice]+(agent!==1?2:0));
  p.heat=limit(p.heat+(j.member&&agent===1?5:0)+(j.plan===0?2:0)+[3,10,1][choice]+(agent!==0?3:0));
  p.speed=limit(p.speed+(j.plan===2?2:0)+[1,-3,9][choice]+(agent!==1?2:0));
  if(p.downloads)p.downloads=Math.min(1e9,p.downloads+100*(p.quality+p.heat));
  p.done|=1<<task;p.income+=amount;p.jobs++;s.projects[id]=p;s.job=null;s.jobs++;s.income+=amount;
  return {...salary,id,task,choice}
 }
 function publish(s,id,pay){
  const p=s.projects[id];if(!p||p.downloads||progress(p)<60||s.job)return;
  const score=Math.round((p.heat+p.quality+p.speed+progress(p))/4);
  const amount=score*2+(progress(p)===100?100:0);
  if(!pay(amount))return;
  p.downloads=score*score*20;p.income+=amount;s.income+=amount;return amount
 }
 return {catalog,issue,agents,ranks,level,progress,stats,restore,wage,quote,remaining,start,fixes,finish,publish,design,isUpdate}
})();
if(typeof module!=='undefined'&&module.exports)module.exports=GameStudio;
