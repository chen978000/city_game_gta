// The order here is the order on the phone. Unless marked online, an
// entry appears in both modes. Keep the independent inventory in
// tests/phone-apps.test.mjs in sync when moving or adding an entry.
const phoneShelf=(()=>{
 const motor=id=>MotorNet.open(id),field=id=>FieldNet.open(id);
 const boss=()=>openBossMap(),homes=()=>homeList(false);
 const online='online';
 const layout={
   grid:[
     ['work',showFolder],['mall',showFolder],['settings',()=>openPhoneSettings()],['feedback',()=>phoneFeedback.open()],
     ['garage',motor],['homes',homes],['food',nearbyFood],
     ['city',()=>openAtlas()],['taxi',motor,online],['service',motor,online],
     ['race',invitePlayers],
     ['boss',boss,online],['events',()=>messages(true)],
     ['mahjong',invitePlayers],['pool',chooseVenue],
     ['playFish',chooseVenue],['cards',chooseVenue],['basket',chooseVenue],
     ['campusCS',()=>CampusCS.open(home),online],
     ['weekend',()=>Saturday.open(home)],['ping',chooseVenue],['beach',chooseVenue],
     ['tennis',chooseVenue],['parkRides',chooseVenue],['rowing',chooseVenue],
     ['news',()=>Jingzhou.openNews()],
     ['tower',()=>PhoneTower.open()],['friends',()=>friends(),online]
   ],
   dock:[['dialer',()=>me||guard?.zombie?arrears():Jingzhou.contacts()],['messages',()=>messages()],['photos',()=>photoRoll()],['camera',()=>cameraApp()]],
   work:[
     ['sell',()=>salesList()],['dev',()=>commute()],['cake',()=>cakeShop()],
     ['driver',motor],['takeout',field],['jobs',field],
     ['boss',boss] // Historical shortcut in both Jobs and the online grid.
   ],
   mall:[['kit',field],['shop',motor],['buyHome',()=>homeList(true)],['boards',()=>BoardNet.shop(),online]],
   // The wallet card, low-ammo alert and current-job shortcuts aren't tiles.
   quick:[['wallet',()=>wallet()],['emergency',emergencyAmmo,online],['housing',homes,online]]
 };
 function compile(net){
   const launch=new Map(),shelf={launch};
   for(const [section,rows] of Object.entries(layout)){
     shelf[section]=[];
     for(const [id,open,mode] of rows){
       if(!net&&mode===online)continue;
       shelf[section].push(id);
       launch.set(id,open)
     }
   }
   return shelf
 }
 const network=compile(true),solo=compile(false),city=compile(false);
 city.grid.splice(4,0,'friends');
 city.launch.set('friends',()=>Jingzhou.contacts(true));
 return ()=>me?network:guard?.zombie?solo:city
})();
const folderApps=id=>phoneShelf().launch.get(id)===showFolder?phoneShelf()[id]:null;
function appClick(id){
 if(id==='playRace')id='race';
 const open=phoneShelf().launch.get(id);
 if(!open||!me&&soloCommands(id))return;
 return open(id)
}
function invitePlayers(id){
 ActivityNet.open(id);
 if(gate==='phone'&&!drawer&&!backHome)backHome=home
}
function emergencyAmmo(){
 FieldNet.open('kit');
 const b=document.querySelector('#onContent .primary[data-field="buy-pulse"]');
 b?.focus({preventScroll:true});b?.scrollIntoView({block:'center',behavior:'instant'})
}

function nearbyFood(){
 const el=phone('饿了爸','<div class="onCard"><b>附近美食</b><p>选择店铺导航，或接单赚配送费。</p><button type="button" class="onBtn primary" data-deliver>接外卖单赚钱</button></div><section id="jzFoodList">正在查找附近店铺…</section><button class="onBtn" data-all-food>查看美食地图</button>',home);
 if(!el)return;
 el.onclick=e=>{
  const b=e.target.closest('button');if(!b||!el.isConnected)return;
  if(b.hasAttribute('data-deliver'))return appClick('takeout');
  if(b.hasAttribute('data-all-food'))return openAtlas(null,false,false,false,'food');
  if(!b.dataset.foodSite)return;
  const place=AtlasPlaces.get(Number(b.dataset.foodSite));
  if(!place||!AtlasFood.matches(place)||!AtlasPlaces.live(place)||place.d.blocked)return phoneToast('店铺已休息，换一家试试');
  pin=place.d.id;MapLanding.save(pin);RouteLine.reset();close();toast('已导航至'+place.d.short,2)
 };
 requestAnimationFrame(()=>{
  if(!el.isConnected||gate!=='phone')return;
  const list=el.querySelector('#jzFoodList');if(!list)return;
  AtlasPlaces.sync();
  const o=vehicle||player;
  const rows=AtlasPlaces.all.filter(p=>AtlasFood.matches(p)&&!p.d.blocked&&AtlasPlaces.live(p))
   .map(p=>({d:p.d,dist:hypot(p.d.a-o.x,p.d.b-o.z)})).sort((a,b)=>a.dist-b.dist).slice(0,12);
  list.innerHTML=rows.map(({d,dist})=>'<button type="button" class="onBtn" data-food-site="'+d.id+'">'+esc(d.short||d.name)+' · '+ceil(dist)+'m　导航 ›</button>').join('')||'<p class="onNote">附近暂无营业店铺</p>'
 })
}
