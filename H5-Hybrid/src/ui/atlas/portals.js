// These are signs, not solid obstacles. Use the existing map to confirm
// travel so stepping onto a gate cannot end a race or cancel a mission.
const StreetPortals=MobileScene&&(()=>{
 const sites=new Set([0,2,7,11,17,18,24,27,28,29,30,31,32,33,34,35]);
 const button=$('atlasQuick'),label=button.querySelector('.mapLink');
 let spot=null,near=false,check=-1,px=Infinity,pz=Infinity;
 function enabled(){
   return !vehicle&&!race&&!player.fly&&!player.swim&&!Online.active&&!guard?.zombie&&
     !director&&!viewer&&!gate&&!paused&&!hudPause&&!mutedUI&&!Subway.active()&&
     !guard?.awaitStart&&!guard?.ended&&!CampusCS.active()&&!WorldStream.moving
 }
 function locate(x,z){
   spot=null;
   for(const id of sites){
     const d=districts[id];
     if(!d||(x-d.a)**2+(z-d.b)**2>54**2)continue;
     const angle=id===0?courtStart.a:atan2(d.x-d.a,d.b-d.z);
     // Leave the arrival point and the direct approach to the door clear.
     for(const side of [-.56,.56,1.63,-1.63,PI]){
       const a=angle+side;
       const fit=MapLanding.foot(d.a+5*sin(a),d.b-5*cos(a));
       if(fit){spot={x:fit.a,y:fit.y,z:fit.b,a};return}
     }
   }
 }
 function prompt(on){
   if(near===on)return;
   near=on;
   button.classList.toggle('portalNear',on);
   label.lastChild.textContent=on?(window.parkLanguage.en?'Portals':'传送门'):(window.parkLanguage.en?'Map':'地图');
   button.setAttribute('aria-label',on?(window.parkLanguage.en?'Open portals':'打开传送门'):(window.parkLanguage.en?'Open map':'打开城市地图'))
 }
 function draw(){
   if(!enabled()){prompt(false);return}
   const {x,y,z}=player;
   if(sim>=check||sim<check-.62||abs(x-px)+abs(z-pz)>12){
     check=sim+.6;px=x;pz=z;locate(x,z)
   }
   const d=spot?(x-spot.x)**2+(z-spot.z)**2:Infinity;
   prompt(d<5.6**2&&abs(y-spot.y)<2.3);
   if(d>45**2||abs(y-spot.y)>12)return;
   const a=spot.a,c=cos(a),s=sin(a),h=spot.y+1.33;
   // Reuse the street's emissive instance batch. No texture or extra pass.
   for(let i=0;i<24;i++){
     const b=i*TAU/24,u=cos(b)*1.25;
     dyn.add(trs(m1,spot.x+c*u,h+sin(b)*1.25,spot.z+s*u,.29,.075,.11,-a,0,b+HPI),
       (i+floor(sim*5))%8<2?0xffdd7b:0x43e7d6,7)
   }
   for(let i=0;i<3;i++){
     const u=(i-1)*.21;
     dyn.add(trs(m1,spot.x+c*u,h+1.6+.06*sin(sim*3),spot.z+s*u,.13,.13,.13,-a,0,PI/4),0xffdc79,7)
   }
 }
 function open(){
   if(enabled()&&near)openAtlas(null,false,false,false,'portal');
   else openAtlas()
 }
 return {sites,draw,open,get near(){return near}}
})();
