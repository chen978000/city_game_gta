// The fixed city has almost a million draw handles. Save their original
// matrix, tint and order in typed pages until gameplay needs a mutable list.
// Position data is still kept in the same lossless double precision pages.
const drawPool={
 pages:[],sources:[],batches:[],count:0,building:false,
 begin(){
   this.pages.length=this.sources.length=this.batches.length=this.count=0;
   drawPage=null;drawCursor=0;
   this.building=true
 },
 add(B,k,c,t,e){
   if(B.rowIndex==null||this.batches[B.rowIndex]!==B){
     B.rowIndex=this.batches.length;this.batches.push(B)
   }
   if(B.rowIndex>255||k>=1048576||!Number.isInteger(c)||c<0||c>0xffffff||
       !Number.isInteger(t)||t<0||t>65535)return new CompactDraw(B,k,c,t,e);
   const slot=this.count++,j=slot&8191;
   if(!j)this.pages.push({geometry:new Uint32Array(8192),handle:new Uint32Array(8192),
     tint:new Uint32Array(8192),texture:new Uint16Array(8192),next:new Uint32Array(8192)});
   const p=this.pages[slot>>>13],ref=drawTemp;
   ref.capture(e);
   const source=ref.source;
   if(source.pageId==null){source.pageId=this.sources.length;this.sources.push(source)}
   p.geometry[j]=source.pageId*8192+ref.offset;
   p.handle[j]=(B.rowIndex<<24)|(ref.size<<20)|k;
   p.tint[j]=c;p.texture[j]=t;
   return slot+1
 },
 get(id,row){
   const n=id-1,p=this.pages[n>>>13],j=n&8191,addr=p.geometry[j],h=p.handle[j];
   row.B=this.batches[h>>>24];row.k=h&1048575;row.t=p.texture[j];row.c=p.tint[j];
   row.source=this.sources[addr>>>13];row.offset=addr&8191;row.size=h>>>20&15;
   row.id=id;
   return row
 },
 next(id){const i=id-1;return this.pages[i>>>13].next[i&8191]},
 link(last,id){const i=last-1;this.pages[i>>>13].next[i&8191]=id}
};
const drawTemp=Object.create(CompactDraw.prototype),drawScratch=[],drawReuse=[];
function readSlot(slot){return typeof slot==='number'?drawPool.get(slot,drawTemp):slot}
class MobilePart{
 constructor(b,type,x,y,z,w,h,d,color,l,solid){
   this.b=b;this.type=type;this.x=x;this.y=y;this.z=z;this.w=w;this.h=h;this.d=d;
   this.color=color;this.l=l;this.solid=solid;this.dead=false;this.falling=false;
   this.drawList=null;this.rowHead=0;this.rowTail=0;this.rowCount=0;this.test=-1
 }
 appendRow(id){
   if(this.rowTail)drawPool.link(this.rowTail,id);else this.rowHead=id;
   this.rowTail=id;this.rowCount++
 }
 get draw(){
   if(this.drawList)return this.drawList;
   const a=this.drawList=new Array(this.rowCount);
   let i=0;
   for(let id=this.rowHead;id;id=drawPool.next(id))a[i++]=drawPool.get(id,Object.create(CompactDraw.prototype));
   return a
 }
 set draw(rows){this.drawList=rows;this.rowHead=this.rowTail=this.rowCount=0}
}
// A night light appended to a wall needs one stable render handle.
 // Its neighbours need no persistent JS mirrors just to set this colour.
function lightHandle(o,index){
 if(o instanceof MobilePart&&!o.drawList&&o.rowCount===index+1)return o.rowTail;
 return o.draw[index]
}
function rowCount(o){return o instanceof MobilePart&&!o.drawList?o.rowCount:o.draw.length}
// Scratch rows are only for synchronous, read-only passes with no callbacks.
function inspectRows(o){
 if(!(o instanceof MobilePart)||o.drawList)return o.draw;
 let i=0;
 for(let id=o.rowHead;id;id=drawPool.next(id)){
   drawScratch[i]=drawPool.get(id,drawReuse[i]??=Object.create(CompactDraw.prototype));i++
 }
 drawScratch.length=i;
 return drawScratch
}
