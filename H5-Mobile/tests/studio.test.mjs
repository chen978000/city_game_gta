import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const A=createRequire(import.meta.url)('../src/gameplay/studio.js');
const reload=s=>A.restore(JSON.parse(JSON.stringify(s)));
test('all projects allow any first task, without sharing progress',()=>{
 const s=A.restore();assert.equal(A.catalog.length,12);
 A.catalog.forEach((c,i)=>{
  assert.equal(c.tasks.length,10);for(let task=0;task<10;task++)assert.ok(A.issue({id:i,task,bug:4}));
  assert.ok(A.start(s,i,9,i%2,0));
  assert.ok(A.finish(s,1,90000,()=>true));
  assert.equal(A.progress(s.projects[i]),10)
 });
 assert.equal(reload(s).jobs,12)
});
test('leave, resume, decline early or duplicate pay and recover wallet failure',()=>{
 const s=A.restore();let cash=0;const pay=n=>{cash+=n;return true};
 assert.equal(A.start(s,0,3,2,100),false);
 assert.ok(A.start(s,0,3,1,100));const copy=reload(s);
 assert.deepEqual(s.job,copy.job);
 assert.equal(A.start(copy,1,1,0,200),false);
 assert.ok(!A.finish(copy,0,200,pay));assert.equal(cash,0);
 assert.ok(!A.finish(copy,0,90000,()=>false));assert.ok(copy.job);
 const receipt=A.finish(copy,0,90000,pay);
 assert.ok(receipt.amount>=100);assert.ok(!A.finish(copy,0,90000,pay));assert.equal(cash,receipt.amount);
 assert.equal(A.start(copy,0,3,1,0),false)
});
test('early release after six tasks, one reward, repeatable maintenance and promotion',()=>{
 let s=A.restore();const pay=()=>true;
 for(let i=0;i<6;i++){
  assert.ok(!A.publish(s,0,pay));A.start(s,0,i,0,0);A.finish(s,2,90000,pay)
 }
 assert.ok(!A.publish(s,0,()=>false));assert.ok(A.publish(s,0,pay));s=reload(s);
 assert.ok(!A.publish(s,0,pay));
 const n=s.projects[0].downloads;
 for(let i=0;i<2;i++){assert.ok(A.start(s,0,3,0,0));A.finish(s,2,90000,pay)}
 assert.equal(A.progress(s.projects[0]),60);assert.ok(s.projects[0].downloads>n);
 assert.ok(A.start(reload(s),1,4,2,0))
});
test('invalid selections cannot be restored as wages',()=>{
 assert.equal(A.restore({job:{id:12,task:0,start:0,agent:0,bug:0}}).job,null)
});
test('selected project, approach and Feishu decision survive leaving the desk',()=>{
 const s=A.restore();
 assert.equal(A.start(s,1,2,0,0,3),false);
 assert.ok(A.start(s,0,2,1,0,1));
 const copy=reload(s);
 assert.equal(copy.job.plan,1);
 copy.job.fix=1;
 const next=reload(copy);
 assert.equal(next.job.fix,1);
 const result=A.finish(next,next.job.fix,36000,()=>true);
 assert.equal(result.amount,150);
 assert.equal(next.job,null);
 assert.equal(next.projects[0].done,4);
 assert.ok(A.start(next,4,6,0,40000,0));
 assert.equal(reload(next).selected,4);
 assert.equal(A.progress(reload(next).projects[0]),10)
});
test('old jobs without an approach still resume at the feedback step',()=>{
 const s=A.restore({job:{id:0,task:2,agent:0,bug:4,start:1}});
 assert.equal(s.job.plan,null);
 assert.equal(s.job.fix,null);
 assert.ok(A.finish(s,2,70000,()=>true))
});
test('studio membership speed and payroll bonus remain scoped to one task',()=>{
 for(const agent of [0,1,2]){
  const normal=A.quote(2,agent),pro=A.quote(2,agent,true);
  assert.equal(pro.seconds,agent===2?normal.seconds:Math.ceil(normal.seconds/1.5))
 }
 const s=A.restore();A.start(s,0,2,0,0,1,true);s.job.fix=1;
 const saved=reload(s),w=A.wage(saved.job,1);
 assert.equal(w.bonus,A.wage({...saved.job,member:false},1).bonus+10);
 assert.equal(A.remaining(saved.job,31000),0);
 saved.job.ad=true;
 const withAd=reload(saved);
 assert.equal(A.wage(withAd.job,1,true).amount,w.base*2+w.bonus);
 assert.equal(A.wage(withAd.job,1).amount,A.wage(saved.job,1,true).amount);
 let total=0;const pay=x=>{total+=x;return true};
 A.finish(withAd,1,31000,pay,true);A.finish(withAd,1,31000,pay,true);
 assert.equal(total,2*w.base+w.bonus)
});
