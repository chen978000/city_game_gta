// Single-player projects share the original monitor, Agent terminal and Feishu layout.
function createStudioDesk(btn,isCompact,seatTitle){
 const A=GameStudio;
 let s,id,task,agent,receipt,chat,menu,last,error,notified,opened,elapsed=-1;
 const sku=i=>Online.IapCatalog.STUDIO[i];
 const owned=i=>!!sku(i)&&Online.IapCatalog.isOwned(guard,sku(i).productCode);
 const price=i=>'¥'+sku(i).yuan;
 let buying=null,watching=null,offer=-1;
 const here=g=>guard===g&&!Online.active&&gate==='deskPC'&&g.jz?.studio===s;
 function notify(g,text){
  if(!here(g))return;
  error=text;render()
 }
 function shop(i){
  const item=sku(i);
  const benefit=['使用 Codex 的新任务开发速度提高 50%，每次验收多得 10 金币。','使用 Claude Code 的新任务开发速度提高 50%，每次验收额外增加 5 点项目热度。','从这次起，每项开发任务的基础工资翻倍。绩效、发布奖励不翻倍，不与广告叠加。'][i];
  return '<div class="pc-deal"><section><b>'+item.name+' · '+price(i)+'</b><p>'+benefit+'</p><small>游戏内永久权益，单次购买。'+(i<2?'仅适用于对应的单 AI，不含真实 AI 服务。':'')+'</small><div>'+btn('dismiss','取消')+btn('purchase','确认购买 '+price(i),i,false,'pc-next')+'</div></section></div>'
 }
 function purchase(i){
  if(menu!=='offer'||offer!==i||!sku(i)||owned(i))return;
  menu='';offer=-1;
  const g=guard,api=Online.IapCatalog;
  if(!api.rmbEnabled()){
   render();api.promptLocked(msg=>notify(g,msg),()=>notify(g,''));return
  }
  buying=g;
  const res=api.buyRmb('studio',sku(i).id,r=>{
   if(buying===g)buying=null;
   notify(g,r.msg||'请查看 233 支付结果')
  });
  if(!res.pending)buying=null;
  notify(g,res.pending?'等待 233 支付确认…':res.msg||'暂时无法购买')
 }
 function watch(j){
  const ads=window.parkRewards,g=guard;
  if(!j||j.fix==null||A.remaining(j,Date.now())||owned(2)||j.ad)return;
  if(!ads?.ready){
   return probeAdSupport(msg=>notify(g,msg),()=>notify(g,'广告已就绪，请再次点击观看'),$('pcMonitor').querySelector('[data-pc=ad]'))
  }
  if(ads.busy||!ads.wage)return notify(g,'广告暂不可用，请稍后重试');
  watching=g;notify(g,'完整观看后，自动领取本项双倍基础工资');
  ads.wage((ok,msg)=>{
   if(watching!==g)return;
   watching=null;
   if(guard!==g||Online.active)return;
   const current=g.jz?.studio?.job;
   if(!current||current.start!==j.start||current.id!==j.id||current.task!==j.task)return;
   if(!ok)return notify(g,msg||'观看未完成，可领取原工资');
   current.ad=true;Online.saveSoon();
   if(here(g)){chat=false;menu='';act('wage')}
   else Online.notice('双倍工资已保留，回工位领取')
  })
 }
 function payday(j){
  const salary=A.wage(j,j.fix,owned(2));
  const locked=watching===guard||buying===guard;
  if(salary.multiplier===2)return btn('wage','领取 '+salary.amount+' 金币 · '+(owned(2)?'永久双倍':'本次双倍'),0,locked,'pc-next');
  return choices([btn('wage','领取 '+salary.amount,0,locked),btn('ad','看广告双倍 '+(salary.amount+salary.base),0,locked),btn('offer','永久双倍 '+price(2),2,locked,'pc-vip')])
 }
 function engines(j){
  return A.agents.map((v,i)=>{
   if(i===2&&A.level(s)<2)return '';
   const tab=btn('engine',v,i,!!j,i===agent?'pc-hot':'');
   if(i===2)return tab;
   const vip=owned(i);
   return '<div class="pc-engine">'+tab+btn('offer',vip?'★ 会员':'会员 '+price(i),i,vip||!!j,'pc-vip')+'</div>'
  }).join('')
 }
 function select(i){
  id=i;task=A.catalog[i].tasks.findIndex((_,t)=>!A.isUpdate(A.stats(s,i),t));
  if(task<0)task=0;
  receipt=null;chat=false;menu=''
 }
 function open(){
  const life=Online.Jingzhou.ensure(guard);
  s=life.studio=A.restore(life.studio);
  select(s.job?.id??s.selected??0);
  if(s.job)task=s.job.task;
  agent=s.job?.agent??0;error='';last=-1;opened=Date.now()
 }
 function pay(amount){return Online.spendSolo(-amount,'游戏开发 · '+A.catalog[id].name)}
 function act(op,i){
  const j=s.job;
  error='';
  if(watching===guard||buying===guard)return;
  if(op==='offer'&&sku(i)&&!owned(i)&&(!j&&i<2||j?.fix!=null&&i===2)){menu='offer';offer=i}
  else if(op==='purchase')return purchase(i);
  else if(op==='ad')return watch(j);
  else if(op==='inbox'||op==='agent'){chat=op==='inbox';menu=''}
  else if(op==='dismiss')menu='';
  else if(op==='review'&&j&&!A.remaining(j,Date.now())&&j.fix==null&&i>=0&&i<=2){
   j.fix=i;chat=false;Online.saveSoon()
  }else if(op==='wage'&&j&&j.fix!=null){
   receipt=A.finish(s,j.fix,Date.now(),pay,owned(2));
   if(receipt){
    Online.Jingzhou.event('dev');sfx('chime');
    if(typeof CityLife!=='undefined')CityLife.signal?.('wage');
    if(typeof cityFeat==='function')cityFeat('desk',1);
    Online.saveSoon()
   }else error='未能结算，请检查钱包后重试'
  }else if(j)return;
  else if(op==='projects'||op==='tasks'){menu=menu===op?'':op}
  else if(op==='project'&&A.catalog[i]){select(i);s.selected=i;Online.saveSoon()}
  else if(op==='task'&&A.catalog[id].tasks[i]){task=i;receipt=null;menu=''}
  else if(op==='next')select(id);
  else if(op==='engine'&&A.agents[i])agent=i;
  else if(op==='assign'&&!receipt){
   if(!A.start(s,id,task,agent,Date.now(),i,agent<2&&owned(agent)))return;
   notified=null;Online.saveSoon()
  }else if(op==='release'){
   const amount=A.publish(s,id,pay);
   if(amount){
    receipt={amount,launch:true};sfx('chime');
    Online.Jingzhou.pushNews(guard,'京州游戏团队发布《'+A.catalog[id].name+'》，首日下载量达到 '+s.projects[id].downloads+' 次。');
    Online.saveSoon()
   }else error='未发布，请检查项目进度和钱包'
  }else return;
  render()
 }
 function dropdown(p){
  if(!menu)return '';
  if(menu==='offer')return shop(offer);
  const rows=menu==='projects'?A.catalog.map((c,i)=>{
   const r=A.stats(s,i);
   return btn('project',c.name+'<small>'+(r.downloads?'已上线 · ':'')+A.progress(r)+'%</small>',i,false,id===i?'pc-picked':'')
  }):A.catalog[id].tasks.map((name,i)=>{
   const done=A.isUpdate(p,i),q=A.quote(i,agent,agent<2&&owned(agent));
   return btn('task',name+'<small>'+(done&&!p.downloads?'已完成':(done?'维护 · ':'')+q.seconds+' 秒 · +'+q.base+' 起')+'</small>',i,done&&!p.downloads,task===i?'pc-picked':'')
  });
  return '<div class="pc-pop">'+btn('dismiss','关闭菜单')+'<div class="pc-options">'+rows.join('')+'</div></div>'
 }
 const lunch=['分年级错峰下课','自动选最短队伍','开放提前订餐'];
 const approaches=['先做可玩原型','复用现有系统','优先适配低配机'];
 const lunchProblems=['一年级还没吃完，二年级已经堵在门口。','500 名学生同时选中 1 号窗口，帧率跌至 3 FPS。','两位同学领到了同一张取餐号。'];
 function isLunch(){return id===0&&task===2}
 function plans(){return isLunch()?lunch:approaches}
 function report(j){return isLunch()&&j.plan!=null?lunchProblems[j.plan]:A.issue(j)}
 function fixes(j){return isLunch()&&j.plan!=null?['按班级分批出发','给窗口加排队上限','分时段发取餐号']:A.fixes}
 function choices(items){return '<div class="pc-choices">'+items.join('')+'</div>'}
 function messages(c,j,sec){
  const ready=j&&!sec,canReply=ready&&j.fix==null;
  const text=ready?report(j):receipt?'本次结算 +'+receipt.amount+' 金币，辛苦了！':c.brief;
  return '<section class="pc-chat"><div class="pc-channel"><i>'+(ready?'QA':'GD')+'</i><div><b>'+(ready?'阿杰 · 游戏测试':'老周 · 游戏策划')+'</b><small>'+c.name+' / '+c.tasks[task]+'</small></div><strong>飞书</strong></div>'+
    '<div class="pc-thread"><div class="pc-note"><strong>'+(ready?'测试反馈':'项目私信')+'</strong><p>'+text+'</p></div>'+
    (canReply?'<div class="pc-note"><p>你定个方案，我再跑一次测试。</p></div>':ready?'<p class="pc-sent">'+fixes(j)[j.fix]+'</p>':'')+'</div>'+
    (canReply?choices(fixes(j).map((v,i)=>btn('review',v,i))):'')+
    '<div class="pc-side">'+btn('agent','回到 Agent',0,false,'pc-back')+'</div></section>'
 }
 function log(c,j,sec){
  const q=A.quote(task,agent,j?j.member:agent<2&&owned(agent)),name=c.tasks[task];
  if(!j)return '› 已读取需求「'+name+'」\n'+(isLunch()?'· 午休 30 分钟，500 名学生，只有 4 个窗口。':'· '+c.brief)+'\n· 预计 '+q.seconds+' 秒，基础工资 '+q.base+' 金币。选择方案开始开发。';
  if(!sec&&j.fix!=null){
   const w=A.wage(j,j.fix,owned(2));
   return '✓ '+fixes(j)[j.fix]+' · 验收通过\n基础工资 '+w.base+(w.multiplier===2?' × 2':'')+'　绩效 +'+w.bonus+'　共 '+w.amount+' 金币\n仅基础工资翻倍，广告和永久权益不叠加。'
  }
  if(!sec)return '› '+name+' 测试未通过\n⚠ '+report(j)+'\n· 去飞书回复测试组，选择修复方案。';
  const steps=['› '+(plans()[j.plan]||name),'✓ '+(isLunch()?'已生成 500 名学生，开放 4 个窗口':'已载入「'+name+'」场景配置'),'· '+(isLunch()?'正在模拟午餐高峰':'正在检查碰撞、帧率与存档'),'· 正在导出测试报告'];
  const phase=Math.floor((1-sec/q.seconds)*4);
  return steps.slice(0,1+phase).join('\n')
 }
 function editor(c,p,j,sec){
  const ready=j&&!sec&&j.fix==null,phase=receipt?3:!j?0:sec?1:2;
  const steps=['下达需求','开发测试','修复验收'].map((v,i)=>'<div class="pc-step '+(i<phase?'finish':i===phase?'current':'')+'"><i>'+(i<phase?'✓':i+1)+'</i>'+v+'</div>').join('');
  const release=!p.downloads&&A.progress(p)>=60&&!j?btn('release',A.progress(p)<80?'抢先发布':'发布上线'):'';
  const project='<div class="pc-project">'+btn('projects',c.name+' ▾',0,!!j,'pc-pick')+
   '<div class="pc-steps">'+steps+'</div>'+release+btn('inbox',ready?'飞书 · 1 条新消息':'去飞书看消息',0,false,'pc-inbox'+(ready?' pc-alert':''))+'</div>';
  if(receipt)return project+'<div class="pc-wage"><small>'+c.name+' / '+(receipt.launch?'首发奖励':c.tasks[task]+' · 验收通过')+'</small><strong>+'+receipt.amount+' 金币</strong><p>'+(receipt.launch?'首日下载 '+p.downloads+' 次 · 京州新报已刊登':'含绩效 '+receipt.bonus+' 金币 · 项目进度 '+A.progress(p)+'%')+'</p>'+
   choices([btn('next','继续开发'),btn('projects','切换项目'),btn('leave','下班离开')])+'</div>';
  const action=sec?'<div class="pc-wait"><i></i>'+A.agents[agent]+' 正在运行<small>离座后继续工作</small></div>':
    ready?btn('inbox','查看飞书测试报告',0,false,'pc-next'):j?payday(j):choices(plans().map((v,i)=>btn('assign',v,i)));
  return project+'<div class="pc-edit"><div class="pc-engines">'+engines(j)+'<span id="sdTimer">项目进度 '+A.progress(p)+'%</span></div>'+
    '<div class="pc-content">'+btn('tasks',c.tasks[task]+(j?'':' ▾')+'　'+(isLunch()?'午休铃一响，怎么让全校同学都吃上饭？':A.isUpdate(p,task)?'版本维护':'选择开发任务'),0,!!j,'pc-feature')+
    '<div class="pc-shell"><small>dev@233　~/project-'+(id+1)+'　❯　'+A.agents[agent]+'</small><pre id="pcOutput" translate="no">'+log(c,j,sec)+'</pre>'+(sec?'<pre id="pcCode" aria-hidden="true" translate="no"></pre>':'')+'</div>'+
    '<div class="pc-track"><i id="pcProgress" style="width:'+(j?100:A.progress(p))+'%"></i></div>'+action+'</div></div>'
 }
 function render(){
  const root=$('pcMonitor');if(!root||!s)return;
  const j=s.job,c=A.catalog[id],p=A.stats(s,id),sec=j?A.remaining(j,Date.now()):0;
  const corner=isCompact(),rank=A.level(s);
  const status=error||(sec?'离座后可回来验收':j?'测试通过后即可签收本项工资':A.ranks[rank]+(rank<7?' · 晋升 '+s.jobs%4+'/4':'')+'　质量 '+p.quality+'　热度 '+p.heat+'　性能 '+p.speed+(p.downloads?'　下载 '+p.downloads:A.progress(p)<60?'　完成 6 项可发布':'　可发布'));
  root.className=corner?'pc-mini':'';root.dataset.app=chat?'feishu':'agent';root.dataset.studio='solo';
  root.innerHTML='<div class="pc-top"><b><i></i>　233乐园 / 研发部</b><span>'+Online.esc(seatTitle())+'</span><div class="pc-clock"><small>班次时间</small><time id="pcDay"></time></div>'+btn('compact',corner?'展开':'看工位')+btn('leave','离座',0,false,'pc-exit')+'</div>'+
   (corner?'<div class="pc-mini-task">'+c.name+'<span id="sdTimer">'+(j?'待验收':'可选任务')+'</span></div>':
   '<div class="pc-layout">'+(chat?messages(c,j,sec):'<div class="pc-editor">'+editor(c,p,j,sec)+'</div>')+'</div><div class="pc-foot"><span>'+status+'</span><span>本班耗时　<b id="sdElapsed"></b></span></div>'+dropdown(p));
  paint(sec)
 }
 const clock=n=>String(Math.floor(n/60)).padStart(2,'0')+':'+String(n%60).padStart(2,'0');
 function paint(sec){
  last=sec;
  if($('pcDay'))$('pcDay').textContent=clock(Math.floor(inGameTime()*60)%1440);
  if($('sdElapsed'))$('sdElapsed').textContent=clock(Math.floor((Date.now()-opened)/1000));
  if(!sec)return;
  if($('sdTimer'))$('sdTimer').textContent='剩余 '+sec+' 秒';
  if($('pcProgress'))$('pcProgress').style.width=100*(1-sec/A.quote(task,agent,s.job.member).seconds)+'%';
  const output=$('pcOutput');
  if(output){
   const text=log(A.catalog[id],s.job,sec);
   if(text!==output.textContent){output.textContent=text;output.scrollTop=output.scrollHeight}
  }
 }
 // Render only the visible tail of the mock build log, at most 8 updates/s.
 let codeFrame=-1;
 const sources=['const scene = loadScene(project);','await scene.loadActors();','for (const npc of scene.actors) {','  npc.route = findPath(npc.target);','  npc.update(deltaTime);','}','const frame = render(scene);','test.check(frame.collisions);','await test.runRegression();','build.saveReport();'];
 function typeCode(j){
  const frame=Math.floor((Date.now()-j.start)/125);
  if(frame===codeFrame||isCompact()||chat||document.hidden)return;
  codeFrame=frame;
  const el=$('pcCode');if(!el)return;
  const index=Math.floor(frame/10),line=sources[index%sources.length]||sources[0];
  const lines=[];
  for(let n=Math.max(0,index-3);n<=index;n++){
   const code=n===index?line.slice(0,Math.ceil(line.length*((frame%10)+1)/10))+' ▌':sources[n%sources.length];
   lines.push(String(n+1).padStart(3,'0')+'   '+code)
  }
  el.textContent=lines.join('\n');el.scrollTop=el.scrollHeight
 }
 function tick(){
  const j=guard.jz?.studio?.job;
  if(j&&notified!==j&&!A.remaining(j,Date.now())&&A.catalog[j.id]){
   notified=j;tone(641,811,.157,.036);
   if(gate!=='deskPC')Online.notice(A.catalog[j.id].name+' 开发完成，回工位验收')
  }
  if(gate!=='deskPC'||!s)return;
  const sec=j?A.remaining(j,Date.now()):0;
  if(sec)typeCode(j);
  if(sec!==last&&!sec)render();
  else if(sec!==last||Math.floor((Date.now()-opened)/1000)!==elapsed)paint(sec);
  elapsed=Math.floor((Date.now()-opened)/1000)
 }

 return {open,act,render,tick}
}
