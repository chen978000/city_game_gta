import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

const root = path.resolve(import.meta.dirname, '..');
const src = fs.readFileSync(path.join(root, 'src/online/guide.js'), 'utf8');

function fakeEl(tag) {
  const map = {};
  const el = {
    tagName: tag, id: '', hidden: false, _html: '', textContent: '', style: {}, listeners: {},
    classList: {
      _s: new Set(),
      add(c) { this._s.add(c); }, remove(c) { this._s.delete(c); },
      contains(c) { return this._s.has(c); }, toggle(c, on) { on ? this._s.add(c) : this._s.delete(c); }
    },
    addEventListener(ev, fn) { (this.listeners[ev] ??= []).push(fn); },
    querySelector(sel) { return map[sel] ??= { textContent: '', style: {}, hidden: false, classList: { add() {}, remove() {}, contains() { return false; } } }; },
    _map: map
  };
  Object.defineProperty(el, 'innerHTML', { get() { return el._html; }, set(v) { el._html = v; } });
  return el;
}

function harness(opts = {}) {
  const calls = { goChapter: [], market: [], toast: [], sfx: [], phoneToast: [], draw: [] };
  const hud = fakeEl('div');
  const doc = {
    body: { children: [], appendChild(el) { this.children.push(el); } },
    createElement() { return hud; },
    querySelector() { return null; },
    getElementById() { return null; }
  };
  const ctx = {
    Math, Number, Object, Array, String, Boolean, Set, Map, isFinite,
    max: Math.max, min: Math.min, abs: Math.abs, sin: Math.sin, cos: Math.cos, atan2: Math.atan2,
    hypot: (...a) => Math.hypot(...a), floor: Math.floor, round: Math.round, ceil: Math.ceil,
    TAU: Math.PI * 2, W: 844, H: 390, sim: 1,
    clamp: (v, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, v)),
    guard: { hp: 100, awaitStart: false, ended: '', zombie: false, nextIn: 30, phase: 'ready', mainLedger: {}, unlocked: {}, leases: {}, cityGarage: {}, cityHomes: [] },
    player: { x: 0, y: 0, z: 0, a: 0 },
    vehicle: null, cars: [], paused: false, gate: '', title: '', mutedUI: false, viewer: null, director: null,
    race: null, shootout: null, me: null, inArena: false,
    courtStart: { x: -165, z: 191 },
    soloUser: () => ({ hp: 100 }),
    soloGuns: { pulse: 1 },
    storyState: (g) => (g.mainLedger.city ??= { i: 0, n: 0 }),
    goChapter: (t) => { calls.goChapter.push(t); },
    market: (...a) => { calls.market.push(a); },
    playing: (g) => ['swarm', 'alarm', 'duel', 'infinite'].includes(g.phase),
    CrownWalk: { toggle() {}, get active() { return false; } },
    Takeover: { active() { return false; } },
    Subway: { active() { return false; } },
    toast: (t) => calls.toast.push(t), sfx: (k) => calls.sfx.push(k), bootSound() {},
    phoneToast: (t) => calls.phoneToast.push(t),
    saveSoon() {},
    floorAt: () => 0, terrainDeck: () => 0, blip: (a, b) => Math.hypot(a.x - b.x, a.z - b.z),
    projected: () => ({ x: 420, y: 200, behind: false, in: true }),
    offPin: (...a) => calls.draw.push(['offPin', ...a]), worldText: (...a) => calls.draw.push(['worldText', ...a]),
    document: doc,
    performance: { now: () => 1000 },
    ...opts
  };
  ctx.globalThis = ctx;
  vm.createContext(ctx);
  vm.runInContext(src + '\n;globalThis.__G=Guide;', ctx);
  ctx.hud = hud; ctx.calls = calls; ctx.cities = ctx.guard.mainLedger;
  return ctx;
}

const pen = () => ({
  ops: [],
  save() {}, restore() {}, beginPath() {}, moveTo() {}, lineTo() {}, closePath() {},
  fill() {}, stroke() {}, setLineDash() {},
  createLinearGradient() { return { addColorStop() {} }; },
  fillStyle: '', strokeStyle: '', lineWidth: 1, lineJoin: ''
});

test('fresh save starts the director at walk with a HUD card and ground marker', () => {
  const h = harness();
  const G = h.__G;
  G.tick(0.1);
  let d = G.snapshot();
  assert.equal(d.active, true);
  assert.equal(d.step, 0);
  assert.ok(d.world && Math.hypot(d.world.x, d.world.z) > 5, 'breadcrumb ring ahead');
  assert.equal(h.hud.hidden, false);
  assert.match(h.hud._map['.gdTitle'].textContent, /先走起来/);
  assert.equal(h.hud._map['.gdGo'].hidden, true);
  // ring + beam are drawn onto the marker canvas
  const p = pen();
  G.mark(p);
  assert.ok(h.calls.draw.some(c => c[0] === 'worldText' && /跟着光圈走/.test(c[1])));
});

test('steps follow story chapters, and the action button opens the right flow', () => {
  const h = harness();
  const G = h.__G;
  G.tick(0.1);
  const s = h.guard.mainLedger.city;
  s.i = 1; s.n = 0; G.tick(0.1);
  assert.equal(G.step, 1);
  assert.match(h.hud._map['.gdGo'].textContent, /电话销售/);
  G.act();
  assert.deepEqual(h.calls.goChapter, ['sell']);

  s.i = 2; G.tick(0.1);
  assert.match(h.hud._map['.gdGo'].textContent, /商城/);
  G.act();
  assert.deepEqual(h.calls.market, [['gun', '全部', 'pulse']]);

  s.i = 3; G.tick(0.1);
  assert.equal(h.guard.nextIn, 0, 'wave is made ready on the first fight step');
  assert.match(h.hud._map['.gdGo'].textContent, /开战/);
  G.act();
  assert.deepEqual(h.calls.goChapter, ['sell', 'mob']);

  // drive step points at the nearest parked car; no button, marker on the car
  h.cars.push({ x: 24, y: 0, z: 4, dead: false, sp: 0 });
  s.i = 4; G.tick(0.1);
  assert.equal(G.step, 4);
  assert.equal(h.hud._map['.gdGo'].hidden, true);
  assert.match(G.snapshot().world.label, /上车/);
  assert.equal(G.snapshot().world.x, 24);
  // while driving, the marker moves ahead like a checkpoint
  h.vehicle = { x: 0, y: 0, z: 0, a: 1.57 };
  G.tick(0.1);
  assert.match(G.snapshot().world.label, /继续开/);
  h.vehicle = null;

  s.i = 5; G.tick(0.1);
  assert.equal(G.step, 5);
  assert.match(G.snapshot().world.label, /软件园 D4/);
  G.act();
  assert.deepEqual(h.calls.goChapter, ['sell', 'mob', 'site']);
});

test('finishing chapter six completes the director once and saves the flag', () => {
  const h = harness();
  const G = h.__G;
  G.tick(0.1);
  const s = h.guard.mainLedger.city;
  s.i = 6;
  G.tick(0.1);
  assert.equal(G.snapshot().done, true);
  assert.equal(G.snapshot().active, false);
  assert.equal(h.hud.hidden, true);
  assert.ok(h.calls.toast.some(t => /引导完成/.test(t)));
  assert.ok(h.calls.sfx.includes('chime'));
  G.tick(0.1);
  assert.equal(h.calls.toast.filter(t => /引导完成/.test(t)).length, 1);
});

test('old saves skip the director, and skip stops it for new saves', () => {
  const old = harness();
  old.guard.mainLedger.city = { i: 3, n: 0 };
  old.__G.tick(0.1);
  assert.equal(old.__G.snapshot().done, true);
  assert.equal(old.__G.snapshot().active, false);

  const fresh = harness();
  fresh.__G.tick(0.1);
  assert.equal(fresh.__G.snapshot().active, true);
  fresh.__G.skip();
  assert.equal(fresh.__G.snapshot().active, false);
  assert.equal(fresh.__G.snapshot().skip, true);
  fresh.__G.tick(0.1);
  assert.equal(fresh.__G.snapshot().active, false);
  assert.equal(fresh.hud.hidden, true);
});

test('HUD hides during battle and phone gate, and marker redirects off-screen targets', () => {
  const h = harness();
  const G = h.__G;
  G.tick(0.1);
  const s = h.guard.mainLedger.city;
  s.i = 3;
  h.guard.phase = 'swarm';
  G.tick(0.1);
  assert.equal(h.hud.hidden, true);
  h.guard.phase = 'ready';
  G.tick(0.1);
  assert.equal(h.hud.hidden, false);
  // walk step with the ring behind the camera falls back to an edge arrow
  s.i = 0;
  G.tick(0.1);
  h.projected = () => ({ x: 0, y: 0, behind: true, in: false });
  const p = pen(); G.mark(p);
  assert.ok(h.calls.draw.some(c => c[0] === 'offPin'));
});
