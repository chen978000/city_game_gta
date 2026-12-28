const cube=new T.BoxGeometry(),barrel=new T.CylinderGeometry(.5,.5,1,12),orb=new T.IcosahedronGeometry(.56,0),boulder=new T.DodecahedronGeometry(.58,0);
const bits=[],moving=[],groups=[];
// Align render regions with the existing 72 m visibility grid. A cell
// belongs to exactly one region, including on the negative side of town.
const TILE_SPAN=72*6;
function cellTiers(cell){
 // Cold cells retain only packed logical handles. Build the five lists
 // lazily, only for cells actually selected by the current camera.
 if(!cell.tiers){
   const tiers=cell.tiers=[[],[],[],[],[]];
   for(const code of cell.slots)tiers[code&7].push(code>>>3)
 }
 return cell.tiers
}
class Batch{
 constructor(geom,cap,dynamic=false,cast=true,mirror=true,mat=solidMat){
  this.g=geom.clone();this.cap=cap;this.dynamic=dynamic;this.cast=cast;this.mirror=mirror;
  this.a=new T.InstancedBufferAttribute(new Float32Array(4*cap),4);this.g.setAttribute('detail',this.a);
  const mesh=this.mesh=new T.InstancedMesh(this.g,mat,cap);
  mesh.count=0;mesh.frustumCulled=false;mesh.instanceColor=new T.InstancedBufferAttribute(new Float32Array(3*cap),3);
  if(dynamic&&cast)mesh.layers.enable(1);
  if(dynamic){moving.push(this);for(const a of [this.a,mesh.instanceColor,mesh.instanceMatrix])a.setUsage(T.DynamicDrawUsage);}
  this.dirty=true;scene.add(mesh);groups.push(this);
 }
 add(mat,c=0xffffff,t=0,u=1,v=1,ao=1){
  let m=this.mesh,available=this.returned?.length;if(!available&&m.count===this.cap)return -1;
  let i=available?this.returned.pop():m.count++;m.setMatrixAt(i,mat);m.setColorAt(i,col.setHex(c,T.LinearSRGBColorSpace));this.a.setXYZW(i,t,u,v,ao);this.dirty=true;return i;
 }
 flush(){
  if(!this.dirty)return;this.dirty=false;
  const m=this.mesh;if(!m.count)return;
  m.instanceMatrix.needsUpdate=m.instanceColor.needsUpdate=this.a.needsUpdate=true;
  if(this.dynamic)for(const a of [m.instanceMatrix,m.instanceColor,this.a]){a.clearUpdateRanges();a.addUpdateRange(0,m.count*a.itemSize);}
 }
}
// GPU residency for static geometry. Logical handles stay stable across camera movement.
// A transform edit updates just its current render slot, never the entire city.
class DistrictBatch {
 constructor(geometry,reserve,visibleMax,cast=true,mirror=true,style=0){
   this.dynamic=false;this.cast=cast;this.mirror=mirror;this.style=style;
   this.g=geometry.clone();this.cap=reserve;this.maxKeep=visibleMax;
   // Do not allocate the CPU and GPU copies of an entire desktop view at
   // startup. A dense mobile view can still grow to the same logical cap.
   const initial=globalThis.parkMobileDevice?min(visibleMax,ceil(visibleMax*(phoneGraphics ? .16 : .4)/2048)*2048):visibleMax;
   const out=this.drawn=new T.InstancedMesh(this.g,solidMat,initial);
   out.count=0;out.frustumCulled=false;
   out.instanceColor=new T.InstancedBufferAttribute(new Float32Array(3*initial),3);
   this.detail=new T.InstancedBufferAttribute(new Float32Array(4*initial),4);
   this.g.setAttribute('detail',this.detail);
   for(const attr of [out.instanceMatrix,out.instanceColor,this.detail])attr.setUsage(T.DynamicDrawUsage);
   // On phones the immutable repair transform is also the render source.
   // Only the visible set needs full float matrices. A live edit detaches
   // its slot, leaving the original intact for repair or slot recycling.
   this.frames=globalThis.parkMobileDevice?[]:null;
   this.storage=this.frames?null:new Float32Array(16*reserve);
   // Most phones retain nearly a million source colours, all RGB hex.
   // Keep those bytes packed and expand only the active view for WebGL.
   this.paint=phoneGraphics?new Uint8Array(3*reserve):new Float32Array(3*reserve);
   this.a=new T.InstancedBufferAttribute(new Float32Array(4*reserve),4);
   this.map=new Int32Array(reserve).fill(-1);this.keys=new Int32Array(visibleMax);
   this.plot=new Uint16Array(reserve);this.culled=new Uint8Array(reserve);this.inside=false;this.gids=new Int32Array(reserve);this.epoch=new Uint16Array(reserve);
   this.sorted=[];this.cells=new Map();this.dirty=true;this.changed=true;this.loaded=0;
   this.mx0=1e9;this.mz0=1e9;this.my0=1e9;this.lod=-1;this.size=0;
   this.activeLo=1e9;this.activeHi=-1;
   this.shift=1;this.loss=0;this.truncated=0;
   this.tiled=!!globalThis.parkMobileDevice;
   if(this.tiled){
     this.tiles=new Map();this.bins=new Map();
     this.position=new Int32Array(reserve).fill(-1);
     this.regionX=Infinity;this.regionZ=Infinity;this.radius=0
   }
   const B=this;
   this.mesh={
     get material(){return out.material},
     get count(){return B.size},set count(n){B.size=n;if(!n){if(B.frames)B.frames.length=0;B.map.fill(-1);B.plot.fill(0);B.cells.clear();B.changed=true;B.loaded=0;B.epoch.fill(0);B.loss=B.truncated=0;B.sorted.length=0;B.returned=[];if(B.tiles){B.position.fill(-1);B.tiles.clear();B.bins.clear();B.regionX=Infinity}}},
     get visible(){return out.visible},set visible(v){out.visible=v},
     setMatrixAt(i,m){
       if(B.frames){
         let slot=B.frames[i];
         if(!(slot instanceof Float32Array))slot=B.frames[i]=new Float32Array(16);
         m.toArray(slot)
       }else m.toArray(B.storage,16*i);
       const a=B.map[i];if(a>=0){out.setMatrixAt(a,m);B.mark(a)}
     },
     getMatrixAt(i,m){
       if(!B.frames){m.fromArray(B.storage,16*i);return}
       const slot=B.frames[i];
       if(slot instanceof Float32Array)m.fromArray(slot);
       else {const temp=B.readback??=new Float32Array(16);slot.write(temp,0);m.fromArray(temp)}
     },
     setColorAt(i,c){
       if(phoneGraphics)B.storeRGB(i,c.getHex(T.LinearSRGBColorSpace));
       else c.toArray(B.paint,3*i);
       let a=B.map[i];if(a>=0){out.setColorAt(a,c);B.mark(a)}
     },
     getColorAt(i,c){
       c.fromArray(B.paint,3*i);
       if(phoneGraphics)c.multiplyScalar(1/255)
     }
   };
   groups.push(this);scene.add(out)
 }
 storeRGB(i,c){
   const j=i*3;
   this.paint[j]=c>>>16;this.paint[j+1]=c>>>8;this.paint[j+2]=c
 }
 mark(i){this.activeLo=min(i,this.activeLo);this.activeHi=max(i,this.activeHi);this.dirty=true}
 growView(){
   const out=this.drawn,count=min(this.maxKeep,out.instanceMatrix.count*2);
   // WebGL buffers cannot resize in place. Release the old bindings while
   // the old attributes are still attached. Keep the mesh and logical IDs.
   out.dispose();this.g.dispose();
   const grow=old=>{
     const a=new old.array.constructor(count*old.itemSize);
     a.set(old.array);
     return new T.InstancedBufferAttribute(a,old.itemSize,old.normalized).setUsage(T.DynamicDrawUsage)
   };
   out.instanceMatrix=grow(out.instanceMatrix);
   out.instanceColor=grow(out.instanceColor);
   this.g.setAttribute('detail',this.detail=grow(this.detail));
   if(this.lots)this.g.setAttribute('lotData',this.lots=grow(this.lots))
 }
 zoomSize(a,i,r){
   let w=a[i]*a[i]+a[i+1]*a[i+1]+a[i+2]*a[i+2],d=a[i+8]*a[i+8]+a[i+9]*a[i+9]+a[i+10]*a[i+10],h=a[i+4]*a[i+4]+a[i+5]*a[i+5]+a[i+6]*a[i+6];
   let big=max(w,h,d),small=min(w,h,d),face=w+h+d-big-small;
   if(this.style===3)return big>2100?4:3;
   if(this.style===2)return face>17?2:face>3.8?1:0;
   if(big>2304||face>209||big>361&&face>44||r===61)return 4;
   if(big>196&&face>6||face>22||r>=64&&face>9.24||r>=260)return 3;
   if(face>5.81||big>45&&face>1.1||r>=64&&big>13)return 2;
   if(big>9&&face>.59||face>1.58||big>17&&r===7||r>=80&&face>1.09)return 1;
   return 0
 }
 add(m,c=0xffffff,t=0,u=1,v=1,ao=1,priority=0,owner=null){
   const bin=this.returned;
   if(!bin?.length&&this.size>=this.cap){this.loss++;return -1}
   const k=bin?.length?bin.pop():this.size++,e=m.elements;
   if(this.frames)this.frames[k]=new CompactDraw(this,k,c,t,e);
   else m.toArray(this.storage,k*16);
   if(phoneGraphics)this.storeRGB(k,c);
   else col.setHex(c,T.LinearSRGBColorSpace).toArray(this.paint,k*3);
   this.a.setXYZW(k,t,u,v,ao);this.culled[k]=this.inside?1:0;this.plot[k]=0;
   const x=floor(e[12]/72),z=floor(e[14]/72),tier=max(priority,this.zoomSize(e,0,t)),key=8192*x+z;
   this.gids[k]=key;
   if(this.tiled){
     // A single stable repair transform (CompactDraw) is shared with gameplay.
     // Damage can change the live matrix or colour while the cell is asleep.
     // Never rewrite an owner's draw list or store rounded copies on travel.
     let cell=this.bins.get(key);
     if(!cell){
       const tx=floor(x/6),tz=floor(z/6),id=tx*8192+tz;
       let tile=this.tiles.get(id);
       if(!tile){
         tile={x:(tx+.5)*TILE_SPAN,z:(tz+.5)*TILE_SPAN,cells:[],active:false};
         tile.active=this.inWindow(tile);
         this.tiles.set(id,tile)
       }
       cell={key,x:x*72+36,z:z*72+36,slots:[],tiers:null,dist:0};
       tile.cells.push(cell);this.bins.set(key,cell);
       if(tile.active)this.cells.set(key,cell)
     }
     this.position[k]=cell.slots.length;
     cell.slots.push((k<<3)|tier);
     if(cell.tiers)cell.tiers[tier].push(k)
   }else{
     let cell=this.cells.get(key);
     if(!cell){cell={x:x*72+36,z:z*72+36,tiers:[[],[],[],[],[]],dist:0};this.cells.set(key,cell)}
     cell.tiers[tier].push(k,++this.epoch[k])
   }
   this.dirty=this.changed=true;return k
 }
 release(k){
   if(k<0||k>=this.size)return;
   if(this.tiled){
     const cell=this.bins.get(this.gids[k]),i=this.position[k];
     if(i<0||!cell||i>=cell.slots.length||(cell.slots[i]>>>3)!==k)return;
     const last=cell.slots.pop();
     if(i<cell.slots.length){cell.slots[i]=last;this.position[last>>>3]=i}
     this.position[k]=-1;cell.tiers=null;
     this.map[k]=-1;this.frames[k]=null
   }else{
     const cell=this.cells.get(this.gids[k]);
     if(cell)cell.released=true;
     ++this.epoch[k]
   }
   (this.returned??=[]).push(k);this.changed=true
 }
 inWindow(tile){
   const dx=max(0,abs(this.regionX-tile.x)-TILE_SPAN*.5);
   const dz=max(0,abs(this.regionZ-tile.z)-TILE_SPAN*.5);
   const r=this.radius+(tile.active?96:0);
   return dx*dx+dz*dz<=r*r
 }
 tileWindow(x,z,radius){
   if(radius===this.radius&&abs(x-this.regionX)+abs(z-this.regionZ)<36)return;
   this.regionX=x;this.regionZ=z;this.radius=radius;
   for(const tile of this.tiles.values()){
     const active=this.inWindow(tile);
     if(active===tile.active)continue;
     tile.active=active;
     for(const cell of tile.cells){
       if(active)this.cells.set(cell.key,cell);
       else {this.cells.delete(cell.key);cell.tiers=null}
     }
     this.changed=true
   }
 }
 remap(){
   const p=camera.position,Y=min(410,abs(p.y)),dir=camera.getWorldDirection(vv),h=hypot(dir.x,dir.z);
   const level=quality||0;
   const lean=phoneGraphics&&level===0;
   const factor=level===0?.79:level===2?1.18:1;
   const far=level===0?1550:level===2?2510:2095;
   const yaw=atan2(dir.x,-dir.z),fov=camera.fov*.008727;
   const cone=Math.atan(Math.tan(fov)*max(1,camera.aspect))+(lean ? .30 : .519);
   const gain=clamp((.94-abs(dir.y))/.37);
   const floorStep=lean&&(this===stat||this===pillars)?3:8,step=lean?14:25;
   const tight=lean&&this.tiled&&budget.tier<2&&!budget.setting;
   if(!this.changed&&tight===this.tight&&level===this.lod&&abs(p.x-this.mx0)<step&&abs(p.z-this.mz0)<step&&
      abs(p.y-this.my0)<floorStep&&abs(ang(this.yaw,yaw))<(lean ? .18 : .263)&&
      abs(dir.y-this.pitch)<.15&&abs(this.cone-cone)<.10)return;
   this.tight=tight;this.changed=false;this.mx0=p.x;this.my0=p.y;this.mz0=p.z;this.yaw=yaw;this.cone=cone;this.pitch=dir.y;this.lod=level;
   const old=this.drawn.count,order=this.sorted;order.length=0;
   // Only the GPU view changes. Keep the complete cell index, contacts,
   // original transforms and damage records even when a panel is offscreen.
   const paths=lean?[96**2,155**2,260**2,430**2,930**2]:
     [(108*factor+49)**2,(260*factor+51)**2,(578*factor+51)**2,(1130*factor+51)**2,(far+51)**2];
   const side=cos(cone),vx=dir.x/(h||1),vz=dir.z/(h||1);
   for(const cell of this.cells.values()){
     if(cell.released){
       for(const ids of cell.tiers){
         let n=0;
         for(let i=0;i<ids.length;i+=2){
           const k=ids[i],stamp=ids[i+1];
           if(this.epoch[k]===stamp){ids[n++]=k;ids[n++]=stamp}
         }
         ids.length=n
       }
       cell.released=false;
       if(!cell.tiers[0].length&&!cell.tiers[1].length&&!cell.tiers[2].length&&
          !cell.tiers[3].length&&!cell.tiers[4].length){
         this.cells.delete(8192*floor(cell.x/72)+floor(cell.z/72));continue
       }
     }
     const x=cell.x-p.x,z=cell.z-p.z,s=x*x+z*z;
     if(s>paths[4]||s>185*185&&x*vx+z*vz<(side*gain-(1-gain))*sqrt(s)-106-Y*.48)continue;
     cell.dist=s+Y*Y*.227;order.push(cell)
   }
   order.sort((a,b)=>a.dist-b.dist);
   for(let j=0;j<old;j++)this.map[this.keys[j]]=-1;
   let n=0,casters=0;
   const detailRange=tight?[43**2,82**2,155**2,285**2]:[55**2,106**2,195**2,360**2];
   const facing=side*gain-(1-gain);
   const shortRange=this===street||this.style===2;
   const cover=Skyline.out,src=this.storage,c=this.paint,d=this.a.array,plan=Skyline.plan;
   let mat=this.drawn.instanceMatrix.array,clr=this.drawn.instanceColor.array,tex=this.detail.array,lots=this.lots?.array;
   loop:for(const b of order){
     for(let l=4;l>=0&&b.dist<=paths[l];l--){
       const ids=cellTiers(b)[l];
       for(let i=0;i<ids.length;i+=this.tiled?1:2){
         const k=ids[i];if((!this.tiled&&this.epoch[k]!==ids[i+1])||cover[this.plot[k]])continue;
         const row=this.frames?.[k];
         if(lean&&row){
           // The cell centre can be 51 m away from the actual instance.
           // Test individual small props too, with room for movement
           // between remaps. Leave large structures and paving intact.
           const x=(row.size?row.source.at(row.offset+3):row[12])-p.x;
           const z=(row.size?row.source.at(row.offset+5):row[14])-p.z;
           const d2=x*x+z*z;
           if(this.culled[k]===2&&(d2>48**2||abs((row.size?row.source.at(row.offset+4):row[13])-p.y)>6.5))continue;
           if(shortRange&&d2>(tight?195**2:245**2)||l<4&&d2>detailRange[l])continue;
           if(d2>48**2&&x*vx+z*vz<facing*sqrt(d2)-(l===4?86:24)-Y*.50)continue
         }
         if(this.culled[k]===1){
           if(b.dist>23104+Y*Y*.227)continue;
           const height=row?.size?Math.fround(row.source.at(row.offset+4)):row?row[13]:src[k*16+13];
           if(abs(p.y-height)>29)continue
         }
         if(n===this.drawn.instanceMatrix.count){
           if(n>=this.maxKeep){this.truncated++;break loop}
           this.growView();
           mat=this.drawn.instanceMatrix.array;clr=this.drawn.instanceColor.array;
           tex=this.detail.array;lots=this.lots?.array
         }
         const a=k*16,off=n*16;
         if(row){
           if(row.size)row.write(mat,off);
           else mat.set(row,off)
         }else for(let j=0;j<16;j++)mat[off+j]=src[a+j];
         for(let j=0;j<3;j++)clr[n*3+j]=c[3*k+j]*(phoneGraphics?1/255:1);
         for(let j=0;j<4;j++)tex[n*4+j]=d[4*k+j];
         if(lots){
           const a=this.plot[k]*4,b=n*4;
           lots[b]=plan[a];lots[b+1]=plan[a+1];lots[b+2]=plan[a+2];lots[b+3]=plan[a+3]
         }
         this.keys[n]=k;this.map[k]=n++;
         if(phoneGraphics&&this.cast&&b.dist<246**2)casters=n;
       }
     }
   }
   if(phoneGraphics&&this.cast){this.shadowCount=casters;this.viewCount=n}
   this.drawn.count=n;this.loaded++;this.activeLo=0;this.activeHi=n-1;this.dirty=true
   if(this.lots&&n){this.lots.clearUpdateRanges();this.lots.addUpdateRange(0,n*4);this.lots.needsUpdate=true}
 }
 flush(){
   this.remap();if(!this.dirty)return;
   const start=this.activeLo,end=this.activeHi;
   if(end>=start)for(const a of [this.drawn.instanceMatrix,this.drawn.instanceColor,this.detail]){
      a.clearUpdateRanges();a.addUpdateRange(start*a.itemSize,(end-start+1)*a.itemSize);a.needsUpdate=true
   }
   this.activeLo=1e9;this.activeHi=-1;this.dirty=false
 }
}
solidMat.defaultAttributeValues.lotData=[0,0,0,0];
function updateTileWindow(x,z){
 if(!MobileScene)return;
 const r=window.parkTileRadius=MobileScene.view.detail;
 for(const b of groups)if(b.tiled)b.tileWindow(x,z,r)
}
if(globalThis.parkMobileDevice)window.parkTileStats=()=>{
 const o={flags:{mobile:!!window.parkMobileDevice,lite:!!window.parkPhoneLite,safe:!!window.parkPhoneSafe,
  saver:!!window.parkMemorySaver,radius:window.parkTileRadius||0},
  heap:performance.memory?round(performance.memory.usedJSHeapSize/1048576):null,gpu:renderer.info.memory,batches:{},
  pos:{x:round(player?.x||0),z:round(player?.z||0),camX:round(camera?.position?.x||0),camZ:round(camera?.position?.z||0)}};
 for(const b of groups){
  if(!b.tiled)continue;
  let live=0,arch=0;
  for(const c of b.cells.values())live+=c.slots.length;
  for(const r of b.tiles.values())if(!r.active)arch++;
  o.batches[b===stat?'stat':b===pillars?'pillars':b===greens?'greens':b===hills?'hills':
   b===farfield?'farfield':b===street?'street':'other']=
   {size:b.size,cap:b.cap,tiles:b.tiles.size,activeTiles:b.tiles.size-arch,archivedTiles:arch,
    activeSlots:live,cells:b.cells.size,gpuCount:b.drawn.count,gpuCap:b.drawn.instanceMatrix.count};
 }
 return o
};
