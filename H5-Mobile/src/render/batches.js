const cube=new T.BoxGeometry(),barrel=new T.CylinderGeometry(.5,.5,1,fastView?7:12),orb=new T.IcosahedronGeometry(.56,0),boulder=new T.DodecahedronGeometry(.58,0);
const bits=[],moving=[],groups=[];
// All interaction handles remain valid even when a cell is outside the view.
// 32 m bins support indoor and per-street visibility tests.
const binWidth=32;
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
// Intern equal (texture, u, v, AO) attributes by their exact float32
// representation. The palette is built once. Gameplay edits are stored
// separately so repeated construction cannot grow the palette indefinitely.
class DetailPalette{
 constructor(capacity){
   this.ids=new Uint32Array(capacity);this.pages=[];this.count=0;
   this.values=new Float32Array(4);
   this.bits=new Uint32Array(this.values.buffer);
   this.table=new Uint32Array(32768);this.edits=new Map()
 }
 setXYZW(k,x,y,z,w){
   const v=this.values,b=this.bits;
   v[0]=x;v[1]=y;v[2]=z;v[3]=w;
   if(!this.table){
     let a=this.edits.get(k);
     if(!a)this.edits.set(k,a=new Float32Array(4));
     a.set(v);this.ids[k]=0;return
   }
   const hash=Math.imul(b[0]^Math.imul(b[1],31)^Math.imul(b[2],149)^Math.imul(b[3],317),0x9e3779b1)>>>17;
   const id=this.table[hash];
   if(id){
     const j=(id-1)&4095,a=this.pages[(id-1)>>>12],i=j*4;
     if(a[i]===v[0]&&a[i+1]===v[1]&&a[i+2]===v[2]&&a[i+3]===v[3]){
       this.ids[k]=id;return
     }
   }
   const index=this.count++,page=index>>>12;
   if(!(index&4095))this.pages[page]=new Float32Array(16384);
   this.pages[page].set(v,(index&4095)*4);
   this.ids[k]=this.table[hash]=index+1
 }
 read(k,j){
   const id=this.ids[k]-1;
   if(id<0)return this.edits.get(k)?.[j]??0;
   return this.pages[id>>>12][(id&4095)*4+j]
 }
 getX(k){return this.read(k,0)}
 getY(k){return this.read(k,1)}
 getZ(k){return this.read(k,2)}
 getW(k){return this.read(k,3)}
 setW(k,w){this.setXYZW(k,this.getX(k),this.getY(k),this.getZ(k),w)}
 setX(k,x){this.setXYZW(k,x,this.getY(k),this.getZ(k),this.getW(k))}
 copy(k,dst,at){
   const id=this.ids[k]-1;
   if(id<0){dst.set(this.edits.get(k),at);return}
   const src=this.pages[id>>>12],i=(id&4095)*4;
   dst[at]=src[i];dst[at+1]=src[i+1];dst[at+2]=src[i+2];dst[at+3]=src[i+3]
 }
 grow(next){
   const old=this.ids;this.ids=new Uint32Array(next);this.ids.set(old);return this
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
   const initial=smallHeap?min(visibleMax,visibleMax>=100000?10240:visibleMax>=40000?4096:1024):compactScene?min(visibleMax,ceil(visibleMax*(phoneGraphics ? .16 : .4)/2048)*2048):visibleMax;
   const out=this.drawn=new T.InstancedMesh(this.g,solidMat,initial);
   out.count=0;out.frustumCulled=false;
   out.instanceColor=new T.InstancedBufferAttribute(new Float32Array(3*initial),3);
   this.detail=new T.InstancedBufferAttribute(new Float32Array(4*initial),4);
   this.g.setAttribute('detail',this.detail);
   for(const attr of [out.instanceMatrix,out.instanceColor,this.detail])attr.setUsage(T.DynamicDrawUsage);
   // On phones the immutable repair transform is also the render source.
   // Only the visible set needs full float matrices. A live edit detaches
   // its slot, leaving the original intact for repair or slot recycling.
   this.frames=(fastView||globalThis.parkMobileDevice)?[]:null;
   this.storage=this.frames?null:new Float32Array(16*reserve);
   // Most phones retain nearly a million source colours, all RGB hex.
   // Keep those bytes packed and expand only the active view for WebGL.
   this.paint=phoneGraphics?new Uint8Array(3*reserve):new Float32Array(3*reserve);
   this.a=smallHeap&&reserve>24000?new DetailPalette(reserve):new T.InstancedBufferAttribute(new Float32Array(4*reserve),4);
   this.map=new Int32Array(reserve).fill(-1);this.keys=new Int32Array(visibleMax);
   this.plot=new Uint16Array(reserve);this.culled=new Uint8Array(reserve);this.inside=false;this.gids=new Int32Array(reserve);this.epoch=new Uint16Array(reserve);
   this.sorted=[];this.cells=new Map();this.dirty=true;this.changed=true;this.loaded=0;
   this.mx0=1e9;this.mz0=1e9;this.my0=1e9;this.lod=-1;this.size=0;
   this.activeLo=1e9;this.activeHi=-1;
   this.shift=1;this.loss=0;this.truncated=0;
   const B=this;
   this.mesh={
     get material(){return out.material},
     get count(){return B.size},set count(n){B.size=n;if(!n){if(B.a instanceof DetailPalette&&!B.a.table)B.a=new DetailPalette(B.cap);if(B.frames)B.frames.length=0;B.map.fill(-1);B.plot.fill(0);B.cells.clear();B.cellData=null;B.local=null;B.changed=true;B.loaded=0;B.epoch.fill(0);B.loss=B.truncated=0;B.sorted.length=0;B.returned=[];}},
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
       
       const slot=readSlot(B.frames[i]);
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
   if(this.frames)this.frames[k]=smallHeap&&drawPool.building?drawPool.add(this,k,c,t,e):new CompactDraw(this,k,c,t,e);
   else m.toArray(this.storage,k*16);
   if(phoneGraphics)this.storeRGB(k,c);
   else col.setHex(c,T.LinearSRGBColorSpace).toArray(this.paint,k*3);
   this.a.setXYZW(k,t,u,v,ao);this.culled[k]=this.inside?1:0;this.plot[k]=0;
   const x=floor(e[12]/binWidth),z=floor(e[14]/binWidth),tier=max(priority,this.zoomSize(e,0,t)),key=8192*x+z;
   let cell=this.cells.get(key);
   if(!cell){
     const build=smallHeap&&drawPool.building&&!this.cellData;
     cell={x:(x+.5)*binWidth,z:(z+.5)*binWidth,tiers:build?null:[[],[],[],[],[]],dist:0,tail:build?0:-1,first:0};
     this.cells.set(key,cell);this.local=null
   }
   const token=++this.epoch[k];
   if(cell.tail>=0){
     // No GPU slots exist during city construction. Use negative entries
     // in the reverse map to chain the previous handle and its tier.
     this.map[k]=-2-cell.tail*8-tier;cell.tail=k+1
   }else{
     if(!cell.tiers)this.editCell(cell);
     cell.tiers[tier].push(k,token)
   }
   this.gids[k]=key;
   this.dirty=this.changed=true;return k
 }
   // Dynamic cuts can return the same handle thousands of times. Prune
   // once per touched district during remapping, after all siblings have
   // returned. This keeps the old epoch pairs out of the resident index.
   release(k){
     if(k<0||k>=this.size)return;
     const cell=this.cells.get(this.gids[k]);
     if(cell){if(!cell.tiers)this.editCell(cell);cell.released=true}

     ++this.epoch[k];(this.returned??=[]).push(k);this.changed=true
   }
 // Once the map has been built, store the five runs contiguously.
 // Recycle the same offsets for read-only passes. A player edit unpacks
 // just its own cell before any handle can be reused in another street.
 *freezeCells(){
   if(!smallHeap||this.cellData)return;
   if(this.a instanceof DetailPalette)this.a.table=null;
   const data=this.cellData=new Uint32Array(this.size+6*this.cells.size);
   const cursor=new Uint32Array(5);
   let at=0,count=0;
   for(const cell of this.cells.values()){
     if(cell.tail<0)continue;
     const start=cell.first=at;at+=6;
     cursor.fill(0);
     for(let id=cell.tail;id;){
       const code=-2-this.map[id-1];cursor[code&7]++;id=code>>>3
     }
     for(let l=0;l<5;l++){
       data[start+l]=at;
       at+=cursor[l];cursor[l]=at
     }
     for(let id=cell.tail;id;){
       const k=id-1,code=-2-this.map[k];
       this.map[k]=-1;data[--cursor[code&7]]=k;id=code>>>3
     }
     data[start+5]=at;cell.tail=-1;
     if((++count&2047)===0)yield
   }
 }
 editCell(cell){
   const data=this.cellData,tiers=cell.tiers=[[],[],[],[],[]];
   if(cell.tail>=0){
     // A slot can be recycled before construction finishes.
     for(let id=cell.tail;id;){
       const k=id-1,code=-2-this.map[k];
       this.map[k]=-1;tiers[code&7].push(this.epoch[k],k);id=code>>>3
     }
     for(const ids of tiers)ids.reverse();
     cell.tail=-1;return
   }
   for(let l=0;l<5;l++){
     const start=cell.first+l;
     for(let i=data[start];i<data[start+1];i++){
       const k=data[i];tiers[l].push(k,this.epoch[k])
     }
   }
 }
 nearby(p){
   // Reuse references while travelling inside a cell. A new or removed
   // cell invalidates the cache, including user construction and repairs.
   const x=floor(p.x/binWidth),z=floor(p.z/binWidth);
   if(this.local&&this.cx===x&&this.cz===z)return this.local;
   this.cx=x;this.cz=z;
   const a=this.local=[],span=ceil(375/binWidth)+1;
   for(let i=x-span;i<=x+span;i++)for(let j=z-span;j<=z+span;j++){
     const c=this.cells.get(i*8192+j);if(c)a.push(c)
   }
   return a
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
   const floorStep=lean&&(this===stat||this===pillars)?3:8,step=lean?5:25;
   if(!this.changed&&level===this.lod&&abs(p.x-this.mx0)<step&&abs(p.z-this.mz0)<step&&
      abs(p.y-this.my0)<floorStep&&abs(ang(this.yaw,yaw))<(lean ? .105 : .263)&&
      abs(dir.y-this.pitch)<(lean?.095:.15)&&abs(this.cone-cone)<.10)return;
   this.changed=false;this.mx0=p.x;this.my0=p.y;this.mz0=p.z;this.yaw=yaw;this.cone=cone;this.pitch=dir.y;this.lod=level;
   const old=this.drawn.count,order=this.sorted;order.length=0;
   // Only the GPU view changes. Keep the complete cell index, contacts,
   // original transforms and damage records even when a panel is offscreen.
   const paths=lean?[44**2,65**2,98**2,164**2,375**2]:
     [(108*factor+49)**2,(260*factor+51)**2,(578*factor+51)**2,(1130*factor+51)**2,(far+51)**2];
   const side=cos(cone),vx=dir.x/(h||1),vz=dir.z/(h||1);
   for(const cell of lean&&this.cells.size>790?this.nearby(p):this.cells.values()){
     if(cell.tail>=0)this.editCell(cell);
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
         this.local=null;this.cells.delete(8192*floor(cell.x/binWidth)+floor(cell.z/binWidth));continue
       }
     }
     const x=cell.x-p.x,z=cell.z-p.z,s=x*x+z*z;
     if(s>paths[4]||s>105*105&&x*vx+z*vz<(side*gain-(1-gain))*sqrt(s)-65-Y*.48)continue;
     cell.dist=s+(lean?min(Y*Y*.1,1200):Y*Y*.227);order.push(cell)
   }
   order.sort((a,b)=>a.dist-b.dist);
   for(let j=0;j<old;j++)this.map[this.keys[j]]=-1;
   let n=0,casters=0;
   const detailRange=[21**2,40**2,75**2,135**2];
   const pitch=dir.y,ySlope=Math.tan(fov+.18),xSlope=Math.tan(min(1.52,cone));
   const greensBatch=this===greens;
   const facing=side*gain-(1-gain);
   const cover=Skyline.out,src=this.storage,c=this.paint,d=this.a.array,plan=Skyline.plan;
   let mat=this.drawn.instanceMatrix.array,clr=this.drawn.instanceColor.array,tex=this.detail.array,lots=this.lots?.array;
   loop:for(const b of order){
     for(let l=4;l>=0&&b.dist<=paths[l];l--){
       const packed=!b.tiers,ids=packed?this.cellData:b.tiers[l];
       const start=packed?ids[b.first+l]:0,stop=packed?ids[b.first+l+1]:ids.length;
       for(let i=start;i<stop;i+=packed?1:2){
         const k=ids[i];if(!packed&&this.epoch[k]!==ids[i+1]||cover[this.plot[k]])continue;
         const row=smallHeap?readSlot(this.frames[k]):this.frames?.[k];
         if(lean&&row){
           // The cell centre can be 23 m away from the actual instance.
           // Test individual small props too, with room for movement
           // between remaps. Leave large structures and paving intact.
           const x=(row.size?row.source.at(row.offset+3):row[12])-p.x;
           const z=(row.size?row.source.at(row.offset+5):row[14])-p.z;
           const d2=x*x+z*z;
           if(this.culled[k]===2&&(d2>48**2||abs((row.size?row.source.at(row.offset+4):row[13])-p.y)>6.5))continue;
           if(l<4&&d2>detailRange[l]||greensBatch&&l<4&&d2>91**2)continue;
           const dy=(row.size?row.source.at(row.offset+4):row[13])-p.y;
           // Project the centre onto camera axes. Keep a generous margin for
           // motion between remaps and skip ordinary off-screen props.
           if(d2>12**2||abs(dy)>14){
             const f=x*vx+z*vz,depth=f*h+dy*pitch;
             let r=l===4?48:l===3?18:9;
             if(row.size===6){
               const a=row.source,i=row.offset;
               r=6+.6*(abs(a.at(i))+abs(a.at(i+1))+abs(a.at(i+2)))
             }
             if(depth< -r||abs(x*vz-z*vx)>(depth+r)*xSlope+r||abs(dy*h-f*pitch)>(depth+r)*ySlope+r)continue
           }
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
         if(d){for(let j=0;j<4;j++)tex[n*4+j]=d[4*k+j]}
         else this.a.copy(k,tex,n*4);
         if(lots){
           const a=this.plot[k]*4,b=n*4;
           lots[b]=plan[a];lots[b+1]=plan[a+1];lots[b+2]=plan[a+2];lots[b+3]=plan[a+3]
         }
         this.keys[n]=k;this.map[k]=n++;
         if(phoneGraphics&&this.cast&&b.dist<100**2)casters=n;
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
