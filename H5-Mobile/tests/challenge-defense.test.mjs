import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

function street(){
  const context=vm.createContext({
    GiantArt:{size:()=>1}, Online:{active:false,arena:false},
    guard:{phase:'swarm',time:1,hits:0,done:2,queue:['web'],waveKills:4},
    max:Math.max,min:Math.min,round:Math.round,now:1,hitTick:0,
    impactNumber(){},spark(){},rr:()=>2,monsters:[{}],hazards:[{}],podShots:[{}],cargo:[],
    openSheet(gate,html){context.result=html}
  });
  for(const path of ['challenge.js','gameplay/combat/hit-detection.js']){
    vm.runInContext(readFileSync(new URL('../src/'+path,import.meta.url),'utf8'),context);
  }
  return context;
}

test('street challenges reduce damage for ordinary and captain targets only in combat',()=>{
  const c=street();
  const hit=captain=>{
    const n={kind:'web',hp:500,captain};
    c.wound(n,150,'direct',false,{});
    return 500-n.hp;
  };
  assert.equal(hit(false),50);
  assert.equal(hit(true),30);
  c.guard.zombie=true;
  assert.equal(hit(true),150);
  c.guard.zombie=false;
  c.guard.phase='ready';
  assert.equal(hit(false),150);
});

test('defeat clears the encounter before revival and keeps completed tiers',()=>{
  for(const phase of ['swarm','alarm','duel','infinite']){
    const c=street(),g=c.guard;
    Object.assign(g,{phase,boss:{},ended:'lost',hp:0});
    c.showRescue();
    assert.equal(g.phase,'ready');
    assert.equal(g.done,2);
    assert.equal(g.boss,null);
    assert.equal(g.nextIn,180);
    for(const list of [g.queue,c.monsters,c.hazards,c.podShots])assert.equal(list.length,0);
    assert.match(c.result,/已退出异动/);
  }
});
