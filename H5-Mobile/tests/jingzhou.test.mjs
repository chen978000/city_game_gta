import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const J = require('../src/online/jingzhou.js');

test('the rented flat is 园区公寓 C 区 (parkc) and never counted as owned', () => {
  assert.equal(J.RENTAL.id, 'parkc');
  assert.match(J.RENTAL.name, /园区公寓/);
  const g = {};
  J.ensure(g);
  assert.equal(J.hasHome(g), false);
});

test('ensure gives a fresh solo save a 10-day rent period and three friends at zero hearts', () => {
  const g = {};
  const s = J.ensure(g);
  assert.equal(s.rent.day, 0);
  assert.equal(s.rent.due, 10);
  assert.equal(s.rent.paid, 0);
  assert.equal(s.rent.arrears, 0);
  assert.equal(s.rent.fine, 0);
  assert.equal(s.rent.locked, false);
  assert.equal(s.intro, 0);
  assert.deepEqual(Object.keys(s.fr).sort(), ['pang', 'qiang', 'yao']);
  for (const id of Object.keys(s.fr)) {
    assert.equal(s.fr[id].h, 0);
    assert.equal(s.fr[id].lastDay, -1);
  }
  assert.deepEqual(s.news, []);
  // 同一个对象反复 ensure 不重置进度
  s.rent.day = 4; s.fr.pang.h = 2;
  assert.equal(J.ensure(g).rent.day, 4);
  assert.equal(J.ensure(g).fr.pang.h, 2);
  assert.equal(g.jz, s);
});

test('rollover charges 500 on day 10 and advances the due day by 10', () => {
  const g = {};
  let cash = 900;
  for (let i = 0; i < 9; i++) {
    const r = J.rollover(g, cash);
    assert.equal(r.event, '');
    assert.equal(r.cash, cash);
  }
  assert.equal(g.jz.rent.day, 9);
  const due = J.rollover(g, cash);
  assert.equal(due.event, 'paid');
  assert.equal(due.amount, 500);
  assert.equal(due.cash, 400);
  assert.equal(g.jz.rent.paid, 1);
  assert.equal(g.jz.rent.due, 20);
  assert.equal(g.jz.rent.arrears, 0);
  assert.equal(g.jz.rent.fine, 0);
  // 下一次到期在第 20 天
  for (let i = 0; i < 9; i++) assert.equal(J.rollover(g, 400).event, '');
  assert.equal(g.jz.rent.day, 19);
  assert.equal(J.rollover(g, 400).event, 'arrears');
  assert.equal(g.jz.rent.day, 20);
});

test('unpaid rent grants 3 days with +10 per day and locks the door on the 4th', () => {
  const g = {};
  const s = J.ensure(g);
  s.rent.day = 9;
  s.rent.due = 10;
  const first = J.rollover(g, 100);
  assert.deepEqual([first.event, first.cash], ['arrears', 100]);
  assert.equal(s.rent.arrears, 1);
  assert.equal(s.rent.fine, 10);
  assert.equal(J.rollover(g, 100).event, 'arrears');
  assert.equal(s.rent.fine, 20);
  assert.equal(J.rollover(g, 100).event, 'arrears');
  assert.equal(s.rent.fine, 30);
  assert.equal(s.rent.locked, false);
  assert.equal(J.rollover(g, 100).event, 'locked');
  assert.equal(s.rent.locked, true);
  assert.equal(s.rent.arrears, 4);
  // 锁门之后仍可继续累积，但不会重复“首次锁门”
  assert.equal(J.rollover(g, 100).event, 'locked');
  // 攒够钱一次结清后，宽限与滞纳清零
  const owed = J.owedNow(s);
  assert.equal(owed, 500 + s.rent.fine);
  s.rent.day = s.rent.due - 1;
  s.rent.locked = false;
  const settled = J.rollover(g, owed);
  assert.equal(settled.event, 'paid');
  assert.equal(settled.cash, 0);
  assert.equal(s.rent.fine, 0);
  assert.equal(s.rent.arrears, 0);
});

test('owning a home stops the rent bill but the calendar keeps moving', () => {
  const g = { cityHomes: ['fuqin'] };
  const s = J.ensure(g);
  s.rent.day = 9;
  s.rent.due = 10;
  const r = J.rollover(g, 100);
  assert.equal(r.event, 'home');
  assert.equal(r.cash, 100);
  assert.equal(s.rent.day, 10);
  assert.equal(s.rent.paid, 0);
  assert.equal(s.rent.locked, false);
  assert.equal(s.homes, 1);
});

test('answering, arriving alone, wrong activities and repeat callbacks never pay',()=>{
 for(const [id,k] of [['yao','hotpot'],['yao','parkRides'],['yao','rowing'],['pang','cards'],['pang','pool'],['pang','ping'],['qiang','race'],['qiang','playFish']]){
  const g={energy:0},s=J.ensure(g);
  assert.equal(J.reply(g,id,'take').heart,0);
  assert.equal(J.complete(g,k),null);
  const q=s.trip={id,act:k,stage:'meet',day:0,x:1,y:0,z:1};
  assert.equal(J.complete(g,k),null);
  q.stage='go';assert.equal(J.complete(g,k),null);
  q.stage='play';assert.equal(J.complete(g,'wrong'),null);
  assert.equal(g.energy,0);
  assert.ok(J.complete(g,k));assert.equal(J.complete(g,k),null);
  assert.equal(s.fr[id].h,1);assert.equal(s.fr[id].met,0);assert.equal(g.energy,1);
  assert.equal(J.reply(g,id,'sms').heart,1);
  assert.equal(J.reply(g,id,'hang').heart,0);
  assert.equal(s.fr[id].quiet,3);
 }
});
test('future or stale trips and corrupt activity data cannot create a reward',()=>{
 const g={},s=J.ensure(g);
 s.trip={id:'yao',act:'hotpot',stage:'play',day:1,x:1,y:0,z:1};
 assert.equal(J.complete(g,'hotpot'),null);
 J.restore(g,{trip:{act:'toString',stage:'play'},fr:{pang:'bad'}});
 assert.equal(g.jz.trip,undefined);assert.equal(g.jz.fr.pang.h,0);
 assert.equal(J.reply(g,'nobody','take'),null)
});
test('accepted outings survive midnight and save reload, but finish only once',()=>{
 const g={cityHomes:[]},s=J.ensure(g);
 s.trip={id:'yao',act:'hotpot',stage:'go',day:0,x:1,y:0,z:1};
 J.restore(g,JSON.parse(JSON.stringify(s)));
 J.rollover(g,500);J.rollover(g,500);
 J.restore(g,JSON.parse(JSON.stringify(g.jz)));
 assert.equal(J.complete(g,'hotpot'),null);
 g.jz.trip.stage='play';
 assert.ok(J.complete(g,'hotpot'));
 assert.equal(g.jz.fr.yao.met,2);
 assert.equal(J.complete(g,'hotpot'),null);
});

test('rent payment after a lock restores access without charging twice',()=>{
 const g={},s=J.ensure(g);s.rent.day=9;
 for(let i=0;i<4;i++)J.rollover(g,0);
 assert.ok(s.rent.locked);
 const paid=J.rollover(g,600);assert.equal(paid.cash,60);
 assert.equal(s.rent.locked,false);assert.equal(J.rollover(g,60).cash,60)
});

test('news keeps only the latest 40 items and dedupes the same line on the same day', () => {
  const g = {};
  J.pushNews(g, '第一条');
  J.pushNews(g, '第一条');
  assert.equal(g.jz.news.length, 1);
  for (let i = 0; i < 60; i++) J.pushNews(g, '第 ' + i + ' 条');
  assert.equal(g.jz.news.length, J.MAX_NEWS);
  assert.equal(g.jz.news.at(-1).t, '第 59 条');
  assert.equal(g.jz.news[0].t, '第 20 条');
});

test('brief and dueIn reflect locked, arrears and normal states', () => {
  const g = {};
  const s = J.ensure(g);
  globalThis.money = n => '¥' + n;
  assert.equal(J.dueIn(s), 10);
  assert.match(J.brief(s, 100), /距交租 10 天/);
  s.rent.day = 9;
  assert.equal(J.dueIn(s), 1);
  assert.match(J.brief(s, 100), /明天交租/);
  s.rent.fine = 30;
  s.rent.locked = true;
  assert.equal(J.owedNow(s), 530);
  assert.match(J.brief(s, 100), /还欠 ¥530/);
});

test('restore accepts a saved slice and tolerates junk from old saves', () => {
  const g = {};
  J.restore(g, { rent: { day: 3, due: 10, paid: 0, arrears: 0, fine: 0, locked: false }, news: [{ d: 1, t: '旧闻' }] });
  assert.equal(g.jz.rent.day, 3);
  assert.equal(g.jz.news.length, 1);
  const g2 = {};
  J.restore(g2, 'oops');
  assert.equal(g2.jz, undefined);
  const s = J.ensure(g2);
  assert.equal(s.rent.due, 10);
});

test('tick: intro opens the room once, then a 10-day clock charges 500 through the solo wallet', () => {
  const keys = ['guard','me','soloUser','inGameTime','Mahjong','openSheet','closeSheet','toast','saveSoon','spendSolo','gate','paused','race','director','viewer','vehicle','$','esc','money','phone','SoloClock','commute'];
  const backup = {};
  for (const k of keys) backup[k] = Object.getOwnPropertyDescriptor(globalThis, k);
  const opened = [], toasts = [];
  const g = { teaChips: 1200 };
  let hour = 9;
  Object.assign(globalThis, {
    guard: g, me: null, gate: '', paused: false, race: null, director: null, viewer: null, vehicle: null,
    soloUser: () => ({ cash: g.teaChips }),
    inGameTime: () => hour,
    Mahjong: { money: x => x.teaChips ?? 100 },
    openSheet: (name, html) => opened.push(html),
    closeSheet: () => {},
    toast: m => toasts.push(m),
    saveSoon: () => {},
    spendSolo: (cost) => { g.teaChips -= cost; return true; },
    $: () => null, esc: s => s, money: n => '¥' + n, phone: () => {},
    SoloClock: { available: () => true, advance: () => {} }, commute: () => {}
  });
  try {
    J.tick(0.016);
    assert.equal(g.jz.intro, 1);
    assert.match(opened[0], /园区公寓/);
    J.tick(0.016);
    assert.equal(opened.length, 1);
    for (let d = 0; d < 10; d++) {
      hour = 23.9; J.tick(0.016);
      hour = 0.2; J.tick(0.016);
    }
    assert.equal(g.teaChips, 700);
    assert.equal(g.jz.rent.paid, 1);
    assert.equal(g.jz.rent.due, 20);
    assert.ok(g.jz.news.some(n => /交了 500 房租/.test(n.t)));
    // 欠租路径：把钱包清空后过完下一个 10 天
    g.teaChips = 0;
    for (let d = 0; d < 10; d++) {
      hour = 23.9; J.tick(0.016);
      hour = 0.2; J.tick(0.016);
    }
    assert.equal(g.jz.rent.arrears, 1);
    assert.equal(g.jz.rent.fine, 10);
    assert.equal(g.teaChips, 0);
  } finally {
    for (const k of keys) {
      if (backup[k]) Object.defineProperty(globalThis, k, backup[k]);
      else delete globalThis[k];
    }
  }
});

test('income prompts track rent, remaining shifts, late fees and rent-free homes',()=>{
 const g={cityHomes:[]},s=J.ensure(g);
 assert.equal(J.cashGoal(g,100).need,500);
 assert.match(J.cashGoal(g,100).hint,/400.*4 班/);
 s.rent.day=9;
 assert.equal(J.cashGoal(g,499).urgent,true);
 assert.match(J.cashGoal(g,499).hint,/1 班/);
 J.rollover(g,400);
 assert.equal(J.cashGoal(g,400).need,510);
 assert.equal(J.cashGoal(g,510).pay,true);
 g.cityHomes=['xidun'];s.savingDay=s.rent.day;s.savingTarget=710;
 assert.equal(J.cashGoal(g,510).need,710);
 assert.doesNotMatch(J.cashGoal(g,510).title,/租/);
});
