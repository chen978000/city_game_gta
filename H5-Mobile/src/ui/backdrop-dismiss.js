// Shared backdrop outside-click dismissal with drag-threshold protection.
const BackdropDismiss=(()=>{
 const NON_DISMISSABLE=new Set([
  'home','angling','bottle','cake','chalk','pebble','hotpot',
  'tennis','workshop','campus','malt','mahjong','landlord',
  'zhouse','result','zresult','phone'
 ]);
 const hypot=Math.hypot;
 function isDialogBackdrop(dialog,e){
  if(!dialog||e.target!==dialog||typeof dialog.getBoundingClientRect!=='function')return false;
  const r=dialog.getBoundingClientRect();
  if(!r||r.width<=0||r.height<=0)return true;
  if(!e.detail&&e.clientX===0&&e.clientY===0)return false;
  return e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom
 }
 function bind(root,isBackdrop,onDismiss,threshold=7){
  if(!root||root.__backdropBound)return;
  root.__backdropBound=true;
  let start=null,moved=false;
  const down=e=>{
   const primary=e.isPrimary!==false&&(e.button===undefined||e.button===0);
   if(!primary||!isBackdrop(e)){start=null;moved=true;return}
   start={id:e.pointerId,x:e.clientX||0,y:e.clientY||0};
   moved=false
  };
  const track=e=>{
   if(start&&e.pointerId===start.id&&hypot((e.clientX||0)-start.x,(e.clientY||0)-start.y)>threshold)moved=true
  };
  const cancel=()=>{start=null;moved=true};
  root.addEventListener('pointerdown',down,true);
  root.addEventListener('pointermove',track,true);
  root.addEventListener('pointerup',track,true);
  root.addEventListener('pointercancel',cancel,true);
  root.addEventListener('click',e=>{
   if(!isBackdrop(e))return;
   if(e.button!==undefined&&e.button!==0&&e.detail)return;
   const drag=moved,started=!!start;
   start=null;moved=false;
   if(drag||!started&&e.detail!==0)return;
   onDismiss(e)
  })
 }
 function resolveSheetDismiss(state){
  if(!state||state.hidden||!state.gate||NON_DISMISSABLE.has(state.gate))return null;
  switch(state.gate){
   case 'pause':
    if(state.awaitStart){
     if(state.pausePage&&state.pausePage!=='main')return {type:'menu',target:'main'};
     return state.hasJoinOnline?null:{type:'resumeGame'}
    }
    return state.isZombie?{type:'zombieResume'}:{type:'resumeGame'};
   case 'zmenu':
    return {type:'zombieResume'};
   case 'ask':
    return {type:'click',selectors:['.confirmBox [data-go="page-settings"]','.confirmBox .uiAction'],fallback:'menuSettings'};
   case 'pack':
    return state.hasGearMenu?{type:'hideGearMenu'}:{type:'closeSheet'};
   case 'fleet':case 'desk':case 'parkLift':
    return {type:'closeSheet'};
   case 'match':
    return {type:'resumeGame'};
   case 'deskPC':
    return {type:'workdayLeave'};
   case 'receipt':
    return {type:'click',selectors:['#receiptDone','button'],fallback:'closeSheet'};
   case 'clothes':
    return {type:'click',selectors:['#clothClose'],fallback:'closeSheet'};
   case 'ideas':
    return {type:'click',selectors:['#ideaBack'],fallback:'closeSheet'};
   case 'arenaKit':
    return {type:'arenaKitToggle'};
   case 'trophy':
    return {type:'click',selectors:['[data-st="back"]'],fallback:'closeSheet'};
   case 'map':
    return {type:'exitAtlas'};
   case 'club':
    return {type:'click',selectors:['#clubExit'],fallback:'closeSheet'};
   case 'csResult':
    return {type:'click',selectors:['#csReturn'],fallback:'closeSheet'};
   case 'race':
    return state.hasRace?{type:'resumeGame'}:{type:'closeSheet'};
   case 'cup':
    return {
     type:'click',
     selectors:[
      '[data-netrace="go"]','[data-wakecup="resume"]','[data-cup="continue"]','[data-stage="continue"]',
      '[data-netrace="leave"]','[data-wakecup="leave"]','[data-cup="leave"]','[data-stage="leave"]'
     ],
     fallback:'closeSheet'
    };
   case 'auth':
    return state.hasArScores?null:{type:'click',selectors:['#arBack','#onBack']};
   default:
    return {type:'closeSheet'}
  }
 }
 return {NON_DISMISSABLE,isNonDismissable:g=>NON_DISMISSABLE.has(g),isDialogBackdrop,bind,resolveSheetDismiss}
})();
if(typeof module!=='undefined'&&module.exports)module.exports=BackdropDismiss;
