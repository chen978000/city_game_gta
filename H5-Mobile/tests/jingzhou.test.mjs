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

test('a friend call raises a heart until 5 and a hang-up lowers it until 0', () => {
  const g = {};
  const s = J.ensure(g);
  g.energy = 0;
  for (let i = 0; i < 7; i++) J.reply(g, 'pang', 'take');
  assert.equal(s.fr.pang.h, 5);
  assert.equal(J.MAX_HEART, 5);
  assert.equal(g.energy, 7);
  for (let i = 0; i < 7; i++) J.reply(g, 'pang', 'hang');
  assert.equal(s.fr.pang.h, 0);
  // 回短信不掉心
  J.reply(g, 'yao', 'take');
  const sms = J.reply(g, 'yao', 'sms');
  assert.equal(sms.heart, 1);
  // 未知朋友不改数据
  assert.equal(J.reply(g, 'nobody', 'take'), null);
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
