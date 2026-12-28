// Exercise the actual mobile storage code against independent, uncompressed
// data. This test needs Node only. No browser or bundled game is loaded.
import {readFileSync} from 'node:fs';
import {strict as assert} from 'node:assert';
import {performance} from 'node:perf_hooks';
import vm from 'node:vm';
const read=path=>readFileSync(new URL('../src/'+path,import.meta.url),'utf8');
const codec=read('chengdu-map/places-pages.js');
const environment={parkPhoneLite:true,performance,Uint8Array,Uint16Array,Uint32Array,Float32Array,Int32Array};
const {pack,unpack,packTags,restoreTags}=vm.runInNewContext(codec.replace('return {park,packed,track,trim,needed','return {pack,unpack,packTags,restoreTags,park,packed,track,trim,needed')+';SurfacePages',environment);
let seed=3;
function random(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed}
for(const n of [1024,1903,32767,32768,32769,65536,98007,380497]){
  for(const mask of [0,3,31,255]){
    const bytes=Uint8Array.from({length:n},(_,i)=>i%37<9?17:random()>>>16&mask);
    const blocks=packTags(bytes);
    for(const [i,q] of blocks.entries()){
      const expected=bytes.subarray(i*32768,(i+1)*32768);
      assert.deepEqual(restoreTags(q,expected.length).subarray(0,expected.length),expected);
    }
  }
}
for(const Type of [Uint8Array,Float32Array,Uint16Array,Uint32Array]){
  const index=Type===Uint16Array||Type===Uint32Array;
  const a=new Type(225514);
  if(index)for(let i=0;i<a.length;i++)a[i]=(i%97===0?random():i%6===3?i-3:i);
  else{
    const bits=new Uint32Array(a.buffer,0,a.byteLength>>>2);
    for(let i=0;i<bits.length;i++)bits[i]=i%40===0?random():i%5;
    if(Type===Uint8Array)a.fill(17,a.length-2);
  }
  const f=pack(a,index);assert.ok(f);
  let calls=0;
  while(!unpack(f,0))assert.ok(++calls<30);
  assert.ok(calls);
  assert.deepEqual(new Uint8Array(f.result.buffer),new Uint8Array(a.buffer));
}
const code=read('render/batches.js');
const Palette=vm.runInNewContext(code.slice(code.indexOf('class DetailPalette'),code.indexOf('// GPU residency'))+';DetailPalette',environment);
const table=new Palette(70000),src=new Float32Array(70000*4);
for(let k=0;k<70000;k++){
 const q=k%3?[k%256,1,1,1]:[k%256,random()/1e4,-random()/1e7,k/7];
 src.set(q,k*4);table.setXYZW(k,...q);
}
table.table=null;table.grow(90000);
for(let k=0;k<70000;k+=71){table.setW(k,k/13);src[4*k+3]=k/13}
const target=new Float32Array(src.length);
for(let k=0;k<70000;k++)table.copy(k,target,k*4);
assert.deepEqual(src,target);
console.log('Passed tag strips, segmented landmark restore, material lookup, growth and edits.');

// Freeze and unfreeze rows with mixed tiers, including an early release.
// Use the actual insertion path without needing a WebGL canvas.
const District=vm.runInNewContext(code.slice(code.indexOf('class DetailPalette'),code.indexOf('solidMat.defaultAttributeValues'))+';DistrictBatch',{
 ...environment,binWidth:32,max:Math.max,floor:Math.floor,smallHeap:true,phoneGraphics:true,drawPool:{building:true,add:(b,k)=>k+1}
});
const batch=Object.assign(Object.create(District.prototype),{
 size:0,cap:10000,frames:[],a:new Palette(10000),paint:new Uint8Array(30000),map:new Int32Array(10000).fill(-1),
 culled:new Uint8Array(10000),plot:new Uint16Array(10000),gids:new Int32Array(10000),epoch:new Uint16Array(10000),
 cells:new Map(),zoomSize(){return 0}
});
const expected=new Map();
function add(key,level){
 const m={elements:[1,0,0,0,0,1,0,0,0,0,1,0,32*key,0,1,1]};
 const k=batch.add(m,123,3,1,1,1,level);
 if(!expected.has(key))expected.set(key,[[],[],[],[],[]]);
 expected.get(key)[level].push(k);return k
}
for(let i=0;i<5000;i++)add(i%23,(i*7)%5);
const k=expected.get(2)[1].pop();
batch.release(k);assert.equal(add(11,2),k);
for(const step of batch.freezeCells()){}
for(const [key,want] of expected){
 const cell=batch.cells.get(key*8192);
 if(!cell.tiers)batch.editCell(cell);
 for(let j=0;j<5;j++){
   const ids=cell.tiers[j],got=[];
   for(let i=0;i<ids.length;i+=2)if(batch.epoch[ids[i]]===ids[i+1])got.push(ids[i]);
   assert.deepEqual(got,want[j])
 }
}
assert.ok(batch.map.every(n=>n===-1));
console.log('Passed mixed tier ordering and recycled slots in 23 street cells.');
