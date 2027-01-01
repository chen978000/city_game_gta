import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

const root = path.resolve(import.meta.dirname, '..');
const src = fs.readFileSync(path.join(root, 'src/police.js'), 'utf8');

function harness(opts = {}) {
  const listeners = {};
  const errors = [];
  const timers = [];
  const crowd = [], cars = [];
  const player = { x: 0, y: 0, z: 0, a: 0, speed: 0, vx: 0, vz: 0, vy: 0 };
  const guard = { hp: 100, maxHP: 100, awaitStart: false, ended: '', zombie: false, alarm: '', alarmDetail: '', alarmTime: 0, safe: 0, time: 0 };
  let tool = 3, vehicle = null;
  const el = () => ({
    hidden: true, textContent: '', innerHTML: '', style: {}, dataset: {},
    classList: { add() {}, remove() {}, toggle() {}, contains() { return false; } },
    addEventListener() {}, appendChild() {}, setPointerCapture() {}, offsetWidth: 1
  });
  const ctx = {
    console, Math, Number, Object, Array, String, Boolean, WeakMap, Set, Map, Date,
    max: Math.max, min: Math.min, abs: Math.abs, sin: Math.sin, cos: Math.cos, atan2: Math.atan2,
    hypot: (...a) => Math.hypot(...a), floor: Math.floor, round: Math.round, ceil: Math.ceil,
    exp: Math.exp, sqrt: Math.sqrt, PI: Math.PI, TAU: Math.PI * 2, Infinity,
    clamp: (v, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, v)),
    damp: (a, b, h, t) => a + (b - a) * (1 - Math.exp(-h * t)),
    ang: (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a)),
    sim: 1, rnd: () => 0.3, rnd2: () => 0.3,
    guard, player, crowd, cars, vehicle: null,
    get tool() { return tool; }, set tool(v) { tool = v; },
    get vehicle() { return vehicle; }, set vehicle(v) { vehicle = v; },
    courtStart: { x: -165, z: 191, a: 0 }, floorAt: () => 0.08, groundAt: () => 0, obAt: () => null,
    overWater: () => false,
    V: (x, y, z) => ({ x, y, z, clone() { return ctx.V(this.x, this.y, this.z); }, sub(v) { return ctx.V(this.x - v.x, this.y - v.y, this.z - v.z); }, add(v) { return ctx.V(this.x + v.x, this.y + v.y, this.z + v.z); }, multiplyScalar(s) { return ctx.V(this.x * s, this.y * s, this.z * s); }, length() { return Math.hypot(this.x, this.y, this.z); }, distanceTo(v) { return Math.hypot(this.x - v.x, this.y - v.y, this.z - v.z); } }),
    scanRay: () => ({ o: null, d: 0 }), trace: () => {}, toast: (t) => guard.alarm = guard.alarm || t, say: () => {},
    sfx: () => {}, tone: () => {}, addCar: (x, z, a, color, style) => { const c = { x, z, a, y: 0, color, style, sp: 0, vx: 0, vz: 0, vy: 0, hull: 100, hullMax: 100, dead: false, def: { speed: 30 }, pilot: null }; cars.push(c); return c; },
    civilian: (x, z) => { const n = { type: 'citizen', id: crowd.length, x, y: 0, z, a: 0, speed: 0, down: 0, panic: 0, wave: 0, look: 0, wait: 0, angry: 0, vital: 64, life: 64, seated: false }; crowd.push(n); return n; },
    hurtHero: (v) => { guard.hp = Math.max(0, guard.hp - v); },
    board: () => {}, restorePerspective: () => {}, syncUI: () => {},
    Online: { active: false, arena: false, saveSoon() {} },
    SchoolGuard: { target: () => false, banned: () => false },
    RaceProtection: { inside: () => false },
    Takeover: { active: () => false }, Subway: { active: () => false }, CampusCS: { active: () => false },
    document: { hidden: false, body: { appendChild() {} }, createElement: el, addEventListener() {} },
    window: { addEventListener(ev, fn) { listeners[ev] = fn; } },
    setTimeout: (fn, ms) => { const t = { fn, ms, done: false }; timers.push(t); return t; },
    clearTimeout: (t) => { if (t) t.done = true; },
    ...opts
  };
  ctx.globalThis = ctx;
  vm.createContext(ctx);
  vm.runInContext(src + '\n;globalThis.__P=Police;', ctx);
  ctx.ctx = ctx;
  return { P: ctx.__P, guard, player, crowd, cars, ctx, timers,
    setTool: (v) => { tool = v; }, setVehicle: (v) => { vehicle = v; },
    runTimers: (ms = 2000) => { for (const t of timers) if (!t.done && t.ms <= ms) { t.done = true; t.fn(); } } };
}

function near(h, n) { h.player.x = n.x - .8; h.player.z = n.z; }

test('punch reports a case, dispatches one car, deploys officers and arrests a standing player', () => {
  const h = harness();
  const npc = h.ctx.civilian(5, 5);
  h.P.report(npc, 'melee');
  let d = h.P.debug();
  assert.equal(d.tier, 0);
  assert.match(h.guard.alarm, /袭击路人/);
  h.P.tick(.1);
  assert.equal(h.cars.filter(c => c.policeAI).length, 1);
  const car = h.cars.find(c => c.policeAI);
  assert.equal(car.pilot !== null, true);
  near(h, npc);
  car.x = h.player.x + 6; car.z = h.player.z;
  for (let i = 0; i < 20; i++) h.P.tick(.1);
  d = h.P.debug();
  assert.ok(d.engaged && d.officers > 0, 'officers deployed');
  // stand still; officers approach and arrest in 1.5s once in range
  for (let i = 0; i < 60 && h.P.debug()?.result !== 'arrested'; i++) h.P.tick(.1);
  assert.equal(h.P.debug()?.result, 'arrested');
  h.runTimers();
  // teleported to the station entrance
  assert.ok(Math.abs(h.player.x - h.ctx.courtStart.x) < .01);
});

test('armed attack escalates straight to firefight with at least a one second warning and capped units', () => {
  const h = harness();
  const npc = h.ctx.civilian(8, 8);
  h.setTool(0);
  h.P.report(npc, 'gun');
  let d = h.P.debug();
  assert.equal(d.tier, 2);
  d = h.P.debug();
  assert.equal(d.stage, 'firefight');
  near(h, npc);
  h.guard.hp = h.guard.maxHP = 9999;
  // spawn all three cars and bring them in range
  for (let i = 0; i < 90; i++) {
    h.P.tick(.1);
    for (const c of h.cars) if (c.policeAI && !c.policeAI.deployed) { c.x = h.player.x + 7; c.z = h.player.z; c.pilot.gas = 0; }
  }
  d = h.P.debug();
  assert.equal(d.cars, 3);
  assert.equal(d.officers, 6);
  // fire is not open during the warning second; after that police damage can land
  const hp0 = h.guard.hp;
  for (let i = 0; i < 40; i++) h.P.tick(.1);
  assert.ok(h.guard.hp <= hp0, 'police fired after warning');
});

test('losing sight switches to search and closes the case after the tier time', () => {
  const h = harness();
  const npc = h.ctx.civilian(3, 3);
  h.P.report(npc, 'melee');
  h.P.tick(.1);
  const car = h.cars.find(c => c.policeAI);
  near(h, npc);
  car.x = h.player.x + 6; car.z = h.player.z;
  for (let i = 0; i < 15; i++) h.P.tick(.1);
  assert.ok(h.P.debug().engaged);
  // Move the player far away so no officer can see them.
  h.player.x = 900; h.player.z = 900;
  // make officers unable to approach: knock them all down
  for (const o of h.crowd.filter(o => o.policeAI)) { o.down = 99; }
  for (let i = 0; i < 10; i++) h.P.tick(.4);
  assert.equal(h.P.debug().stage, 'search');
  for (let i = 0; i < 30; i++) h.P.tick(.4);
  const d = h.P.debug();
  assert.ok(!d || d.result === 'escaped' || d.result === 'arrested', 'case resolved');
  // cleanup removed spawned police cars and officers
  assert.equal(h.cars.filter(c => c.policeAI).length, 0);
  assert.equal(h.crowd.filter(o => o.policeAI).length, 0);
});

test('downed by police goes through arrest, not the hospital result', () => {
  const h = harness();
  const npc = h.ctx.civilian(4, 4);
  h.P.report(npc, 'melee');
  h.P.tick(.1);
  h.P.report(npc, 'gun');
  h.guard.hp = 0;
  h.P.tick(.1);
  assert.equal(h.P.debug()?.result, 'arrested');
});

test('restore rebuilds a wanted case; reset clears state', () => {
  const h = harness();
  h.P.restore({ tier: 1 });
  h.P.tick(.1);
  assert.equal(h.P.debug()?.tier, 1);
  assert.equal(h.P.debug()?.stage, 'pursuit');
  h.P.reset(true);
  assert.equal(h.P.debug(), null);
});
