// Trace the existing local flood field backwards. Keep only the next segment.
const CrownWalk=(()=>{
 const button=$('crownRoute');
 let target=null,way=null,elapsed=0,stalled=0,px=0,pz=0,refresh=0,retry=false;
 function clear(){target=way=null;elapsed=stalled=refresh=0;retry=false}
 function stop(){clear();retry=true;toast('路线受阻 · 换个位置重新寻路或靠近领取')}
 function toggle(){
   if(target)return clear();
   const box=guard?.prizeBox;
   if(!box||box.taken||gate||Online.active)return;
   if(vehicle)board();
   if(vehicle||player.fly||player.stool||player.skate)return toast('请先回到地面步行');
   clear();target=box;px=player.x;pz=player.z
 }
 button.onclick=toggle;
 function hud(u){
   const p=guard?.prizeBox;
   if(target&&(target!==p||vehicle||!u?.hp||gate||player.fly||guard.zombie))clear();
   const show=!!(u?.hp&&p&&!p.taken&&!gate&&!mutedUI&&guard.phase==='loot'&&!guard.zombie);
   if(button.hidden===show)button.hidden=!show;
   if(!show)return;
   const c=vehicle||player,dx=p.x-c.x,dz=p.z-c.z,a=atan2(dx,-dz)-(vehicle?driveCam:player.a);
   const label=(target?'寻路中 · 点击取消':retry?'重新寻路领取':'♛ 领取首领宝箱')+'　'+'↑↗→↘↓↙←↖'[(round(a*4/PI)+8)&7]+' '+ceil(hypot(dx,dz))+' m';
   if(button.textContent!==label)button.textContent=label
 }
 function plan(dest=target){
   routeTimer=0;rebuildRoutes(1,player);
   let best=Infinity,cell=-1;
   for(let j=0;j<navN;j++){
     if(distanceMap[j]>=30666)continue;
     const dx=2*(j%cols+navX)-dest.x,dz=2*(floor(j/cols)+navZ)-dest.z;
     const score=dx*dx+dz*dz;
     if(score<best){best=score;cell=j}
   }
   if(cell<0||distanceMap[cell]===0)return dest;
   while(distanceMap[cell]>1){
     const d=distanceMap[cell]-1;
     if(cell%cols&&distanceMap[cell-1]===d)cell--;
     else if(cell%cols<cols-1&&distanceMap[cell+1]===d)cell++;
     else if(distanceMap[cell-cols]===d)cell-=cols;
     else if(distanceMap[cell+cols]===d)cell+=cols;
     else return dest
   }
   return {x:2*(cell%cols+navX),z:2*(floor(cell/cols)+navZ)}
 }
 function step(x,z,t){
   if(x||z||gate||isDown('Space')||target!==guard?.prizeBox||target.taken)return clear();
   elapsed+=t;stalled+=t;refresh-=t;
   if(hypot(px-player.x,pz-player.z)>.45){px=player.x;pz=player.z;stalled=0}
   if(elapsed>90||stalled>3)return stop();
   if(stalled>.6&&stalled<1.4){
     const dx=target.x-player.x,dz=target.z-player.z,a=player.a;
     return {x:-dz*cos(a)+dx*sin(a),z:-dz*sin(a)-dx*cos(a)}
   }
   const dist=blip(player,target);
   if(dist<1)return;
   if(dist<3.4)way=target;
   else if(!way||refresh<=0||blip(player,way)<.52){way=plan();refresh=.52}
   const dx=way.x-player.x,dz=way.z-player.z,a=player.a,d=max(.1,hypot(dx,dz));
   return {x:(dx*cos(a)+dz*sin(a))/d,z:(dx*sin(a)-dz*cos(a))/d}
 }
 return {toggle,clear,hud,step,plan,get active(){return !!target}}
})();
