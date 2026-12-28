// Most landmark faces reuse coordinates, colours and UVs from the previous
// few quads. Store a one-byte distance to an identical 32-bit word, or a
// literal. Indices are consecutive apart from short jumps between triangles.
// Keep these pages local: a shot or a repair may need a synchronous read.
const SurfacePages=(()=>{
 const recent=new Uint32Array(8192),pages=new Set(),retiring=new Set(),stride=32768;
 // Re-index only the vertices used by the distant pass. A skyline view
 // must not inflate and upload a whole campus just to show its roofs.
 function outline(g){
   const kept=new Column(Uint32Array);
   broadFaces(g,kept);
   const src=g.attributes,ids=new Uint32Array(src.position.count);
   let n=0;
   for(let i=0;i<kept.length;i++){
     const old=kept.data[i];
     kept.data[i]=(ids[old]||=++n)-1
   }
   const result=new T.BufferGeometry();
   for(const name in src){
     const {array,itemSize,normalized}=src[name],data=new array.constructor(n*itemSize);
     for(let i=0;i<ids.length;i++)if(ids[i]){
       const from=i*itemSize,to=(ids[i]-1)*itemSize;
       for(let j=0;j<itemSize;j++)data[to+j]=array[from+j]
     }
     result.setAttribute(name,new T.BufferAttribute(data,itemSize,normalized))
   }
   result.setIndex(new T.BufferAttribute(kept.pack(n>65535?Uint32Array:Uint16Array),1));
   result.boundingSphere=g.boundingSphere;
   return result
 }
 function changed(mesh){
   const g=mesh.geometry;
   return mesh.children.length||g.index.version||g.attributes.position.version||g.attributes.ink.version||g.attributes.uv.version
 }
 function discardOutline(site,edited=true){
   if(site.outline){
     scene.remove(site.outline);site.outline.geometry.dispose();site.outline=null
   }
   if(edited)site.distant=null
 }
 // A campus can have millions of vertices. A quad's index deltas and
 // repeats of the same material form long, identical tag sequences.
 // Encode independent strips so the decoder uses one fixed scratch row
 // even when several landmarks are partially built in the same frame.
 const strip=new Uint8Array(stride),tmp=new Uint8Array(stride+512);
 const lastTag=new Int32Array(4096);
 function packTags(tags){
   if(!globalThis.parkPhoneLite||tags.length<1024)return null;
   const chunks=[];
   for(let base=0;base<tags.length;base+=stride){
     const end=Math.min(tags.length,base+stride);
     let pos=base,out=0,start=base;
     lastTag.fill(-1);
     function literal(){
       while(start<pos){
         const len=Math.min(128,pos-start);
         tmp[out++]=len-1;
         for(let i=0;i<len;i++)tmp[out++]=tags[start++]
       }
     }
     while(pos+4<=end&&out<stride){
       const key=Math.imul(tags[pos]|tags[pos+1]<<8|tags[pos+2]<<16|tags[pos+3]<<24,0x9e3779b1)>>>20;
       const prev=lastTag[key];lastTag[key]=pos;
       let len=0;
       if(prev>=0)while(len<131&&pos+len<end&&tags[prev+len]===tags[pos+len])len++;
       if(len<4){pos++;continue}
       literal();
       tmp[out++]=128+len-4;tmp[out++]=pos-prev;tmp[out++]=(pos-prev)>>>8;
       pos+=len;start=pos
     }
     pos=end;literal();
     // A full-size strip is stored verbatim, no special flag or copy on read.
     chunks.push(out<end-base?tmp.slice(0,out):tags.slice(base,end))
   }
   return chunks
 }
 function restoreTags(data,n){
   if(data.length===n)return data;
   for(let i=0,k=0;i<data.length;){
     const token=data[i++];
     if(token<128){for(let j=0;j<=token;j++)strip[k++]=data[i++]}
     else{
       const offset=data[i++]|data[i++]<<8;
       for(let j=0;j<token-124;j++,k++)strip[k]=strip[k-offset]
     }
   }
   return strip
 }
 function pack(array,index){
   const n=array.length;
   // Preserve the last UV pair of a mesh with an odd number of vertices.
   const words=index?array:new Uint32Array(array.buffer,array.byteOffset,array.byteLength>>>2);
   const tail=index?null:new Uint8Array(array.buffer,array.byteOffset+words.byteLength,array.byteLength&3).slice();
   const tags=new Uint8Array(words.length);
   let literals=0;
   if(index){
     let previous=0;
     for(let i=0;i<n;i++){
       const value=words[i],delta=value-previous+128;
       if(delta>0&&delta<256)tags[i]=delta;else literals++;
       previous=value
     }
   }else{
     recent.fill(0);
     for(let i=0;i<words.length;i++){
       const word=words[i],key=Math.imul(word^(word>>>16),0x9e3779b1)>>>19,j=recent[key]-1;
       if(j>=0&&i-j<256&&words[j]===word)tags[i]=i-j;
       else literals++;
       recent[key]=i+1
     }
   }
   if(tags.length+literals*words.BYTES_PER_ELEMENT>=array.byteLength*.88)return null;
   const raw=new words.constructor(literals);
   for(let i=0,j=0;i<tags.length;i++)if(!tags[i])raw[j++]=words[i];
   const chunks=packTags(tags);
   return {Type:array.constructor,n,index,tags:chunks?null:tags,chunks,length:tags.length,raw,tail}
 }
 function unpack(field,end){
   const {Type,n,index,tags,chunks,length,raw,tail}=field;
   // Returning before the next collection need not allocate and decode
   // the same array twice. An expired reference always uses the page.
   if(field.prior){
     field.result=field.prior.deref();field.prior=null;
     if(field.result)return true
   }
   if(!field.result){
     const result=field.result=new Type(n);
     field.words=index?result:new Uint32Array(result.buffer,0,length);
     field.i=field.j=0
   }
   const words=field.words;
   let i=field.i,j=field.j;
   while(i<length){
     const stop=Math.min(i+stride,length),base=chunks?i:0;
     const bytes=chunks?restoreTags(chunks[i/stride],stop-i):tags;
     if(index){
       let v=i?words[i-1]:0;
       for(;i<stop;i++)words[i]=v=bytes[i-base]?v+bytes[i-base]-128:raw[j++]
     }else for(;i<stop;i++)words[i]=bytes[i-base]?words[i-bytes[i-base]]:raw[j++];
     if(i<length&&performance.now()>=end){field.i=i;field.j=j;return false}
   }
   if(tail?.length)new Uint8Array(field.result.buffer,words.byteLength).set(tail);
   return true
 }
 // Keep the original BufferAttribute objects. Distant street props and
 // contact spans hold these handles even when the GPU has no resident copy.
 function restore(job,end){
   for(;job.cursor<job.fields.length;job.cursor++){
     const f=job.fields[job.cursor];
     if(!unpack(f,end))return false
   }
   for(const f of job.fields){
     Object.defineProperty(f.attr,'array',{configurable:true,writable:true,value:f.result});
     f.result=f.words=null
   }
   job.cold=false;scene.add(job.mesh);
   return true
 }
 function release(job,initial=false){
   const g=job.mesh.geometry;
   if(changed(job.mesh))return;
   scene.remove(job.mesh);g.dispose();
   // Never hold a strong cache of discarded CPU buffers or retain the
   // whole city's first build. Only a previously visited page may recur.
   if(!initial&&typeof WeakRef==='function'){
     for(const f of job.fields)f.prior=new WeakRef(f.attr.array)
   }
   job.cold=true;job.cursor=0;
   for(const f of job.fields)Object.defineProperty(f.attr,'array',{configurable:true,get(){
     restore(job,Infinity);return f.attr.array
   }})
 }
 const packed=new WeakSet();
 // Finish a landmark while its construction buffer is still hot. Do not
 // retain all raw vertex arrays until the last landmark has been built.
 function park(buf,s,detail=false,grove=false){
   if(!buf?.i?.length||buf.plan||buf.v.byteLength<32768)return buf;
   const mesh=new T.Mesh(geometry(buf),null);
   if(grove){
     const {center,radius}=mesh.geometry.boundingSphere;
     stage(mesh,center.x,center.z,1750+radius,radius+40)
   }else stage(mesh,s.x,s.z,detail?s.near:s.far,s.near,detail?undefined:s);
   return {parked:mesh,props:buf.props}
 }
 function stage(mesh,x,z,range,near,site){
   if(!mesh||packed.has(mesh))return;
   const g=mesh.geometry;
   if(g.attributes.position.array.byteLength<32768||changed(mesh))return;
   const fields=[];
   for(const a of [g.index,g.attributes.position,g.attributes.ink,g.attributes.uv]){
     const f=pack(a.array,a===g.index);
     if(f){f.attr=a;fields.push(f)}
   }
   if(!fields.length)return;
   if(site&&range<9070&&hasOutline(site))site.distant=outline(g);
   const job={mesh,x,z,range,near,site,fields};
   pages.add(job);packed.add(mesh);release(job,true)
 }
 function track(s){
   stage(s.base,s.x,s.z,s.far,s.near,s);
   if(!s.pending)stage(s.detail,s.x,s.z,s.near,s.near);
   for(const mesh of s.uestc?.groves||[]){
     const {center,radius}=mesh.geometry.boundingSphere;
     stage(mesh,center.x,center.z,1750+radius,radius+40)
   }
 }
 function trim(x,z,margin){
   retiring.clear();
   for(const job of pages){
     const d=(x-job.x)**2+(z-job.z)**2;
     if(d>(job.range+margin)**2&&(!job.cold||job.cursor||job.fields[0].result||
         job.site?.outline&&d>(9070+margin)**2))retiring.add(job)
   }
 }
 function recycle(x,z,margin,end){
   for(const job of retiring){
     if(performance.now()>=end)return;
     retiring.delete(job);
     const d=(x-job.x)**2+(z-job.z)**2;
     if(d<=(job.range+margin)**2)continue;
     if(job.site?.outline&&d>(9070+margin)**2)discardOutline(job.site,false);
     if(!job.cold)release(job);
     else if(job.cursor||job.fields[0].result){
       job.cursor=0;
       for(const f of job.fields)f.result=f.words=null
     }
   }
 }
 function needed(x,z,margin,end=0,local=false){
   let count=0;
   for(const job of pages)if(job.cold&&(x-job.x)**2+(z-job.z)**2<((local?job.near:job.range)+margin)**2){
     if(!end||performance.now()>=end||!restore(job,end))count++
   }
   return count
 }
 return {park,packed,track,trim,needed,changed,discardOutline,recycle,get retiring(){return retiring.size}}
})();
