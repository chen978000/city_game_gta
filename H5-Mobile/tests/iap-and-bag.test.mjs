import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = rel => fs.readFileSync(path.join(root, rel), 'utf8');
const IapCatalog = require(path.join(root, 'src/online/iap-catalog.js'));

test('34-item unified catalog: exact counts, unique codes, prices, sport union, and pulse/rapid/bikes blocked', () => {
  const all = IapCatalog.allProducts();
  assert.equal(IapCatalog.VEHICLES.length, 20);
  assert.equal(IapCatalog.DISPATCH.length, 3);
  assert.equal(IapCatalog.WEAPONS.length, 12);
  assert.equal(all.length, 34);

  const codes = new Set(all.map(p => p.productCode));
  assert.equal(codes.size, 34);

  for (const p of all) {
    assert.equal(p.fen, p.yuan * 100, `fen mismatch for ${p.productCode}`);
    assert.ok(p.yuan >= 0 && Number.isInteger(p.fen));
  }

  assert.deepEqual([...IapCatalog.SPORT_STYLES].sort((a, b) => a - b), [2, 5, 6, 28, 29]);
  for (const style of [2, 5, 28, 29]) {
    const v = IapCatalog.vehicle(style);
    assert.ok(v && v.sport && v.yuan === 6 && v.fen === 600);
  }
  const bugatti = IapCatalog.vehicle(6);
  assert.ok(bugatti && bugatti.sport && bugatti.yuan === 8 && bugatti.fen === 800);

  assert.equal(IapCatalog.isRmbSellable('weapon', 'pulse'), false);
  assert.equal(IapCatalog.isRmbSellable('weapon', 'rapid'), false);
  assert.equal(IapCatalog.isRmbSellable('vehicle', 15), false);
  assert.equal(IapCatalog.isRmbSellable('vehicle', 16), false);
  assert.equal(IapCatalog.weapon('pulse').coins, 300);
  assert.equal(IapCatalog.weapon('rapid').coins, 4800);
  assert.equal(IapCatalog.weapon('shell').coins, 399600);
  assert.equal(IapCatalog.weapon('nova').coins, 1493000);
  assert.equal(IapCatalog.vehicle(15).name, '自行车');
  assert.equal(IapCatalog.vehicle(16).name, '摩托车');
  assert.equal(IapCatalog.dispatch('rig-2').yuan, 8);
  assert.equal(IapCatalog.dispatch('rig-3').yuan, 18);
  assert.equal(IapCatalog.dispatch('dragon').yuan, 28);
});

test('source consistency: soloGuns, 20 realistic car names, sport filter, and no stray 3-minute trial copy', () => {
  const packSrc = read('src/pack.js');
  for (const w of IapCatalog.WEAPONS) {
    assert.match(packSrc, new RegExp(`${w.id}:${w.coins}`), `Missing soloGuns price for ${w.id}`);
  }

  const carSources = ['src/motion.js', 'src/garage.js', 'src/cycleworks.js', 'src/motorbikes.js', 'src/vehicles/dynamics.js']
    .map(read).join('\n');
  for (const v of IapCatalog.VEHICLES) {
    assert.ok(carSources.includes(v.name), `Missing realistic vehicle name in sources: ${v.name}`);
  }

  const motorPhone = read('src/online/motor-phone.js');
  assert.match(motorPhone, /\[2,5,6,28,29\]/);
  assert.match(motorPhone, /金币/);
  assert.doesNotMatch(motorPhone, /3 ?分钟/);

  for (const file of ['src/online/market.js', 'src/online/encounters.js', 'src/panels.js', 'src/firefriend.js', 'src/fleet.js']) {
    assert.doesNotMatch(read(file), /3 ?分钟/, `Found stale 3-minute trial copy in ${file}`);
  }
});

test('starting bag is empty of vehicles and buildings, keeps fists/vortex/medkit, and guards placement', () => {
  const invSrc = read('src/inventory.js');
  const challengeSrc = read('src/challenge.js');

  assert.doesNotMatch(challengeSrc, /g\.rides\[0\]\s*=\s*true/);
  assert.match(invSrc, /stockPick:-1/);
  assert.match(invSrc, /g\.planPick=-1/);
  assert.match(invSrc, /g\.rideRanks=Array\(18\)\.fill\(0\)/);
  const startPackBlock = invSrc.slice(invSrc.indexOf('function startPack'), invSrc.indexOf('function randomRide'));
  for (const forbidden of ["'car-4'", "'car-6'", "'car-16'", "'car-17'", "'pact'", "'slot-1'", "'slot-5'", "'plan-1'"]) {
    assert.ok(!startPackBlock.includes(forbidden), `startPack still contains ${forbidden}`);
  }
  for (const kept of ["'slot-4'", "'slot-3'", "'slot-6'"]) {
    assert.ok(startPackBlock.includes(kept), `startPack must keep ${kept}`);
  }

  const placementSrc = read('src/gameplay/items/placement.js');
  assert.match(placementSrc, /if\(!hasPlan\(g,id\)\)return null/);
  assert.match(placementSrc, /const def=sizeOf\(g\);if\(!def\)return null/);
});

test('IapCatalog ownership, idempotency, write-failure rollback, account-switch guard, and coin lock', () => {
  IapCatalog._resetLocks();
  assert.equal(IapCatalog.rmbEnabled(), false);

  const g = { cityGarage: {}, unlocked: {}, leases: {}, iapOwned: {}, emberPact: false };

  assert.equal(IapCatalog.lockCoin('weapon', 'nova'), true);
  assert.equal(IapCatalog.lockCoin('weapon', 'nova'), false);
  IapCatalog.unlockCoin('weapon', 'nova');
  assert.equal(IapCatalog.lockCoin('weapon', 'nova'), true);
  IapCatalog.unlockCoin('weapon', 'nova');

  let cleared = 0;
  const mismatch = IapCatalog.recordVerifiedPurchase({
    g,
    productCode: 'car_2',
    expectedOwner: 'u:100',
    currentOwner: 'u:200',
    orderId: 'ord-1',
    clearTrial: () => cleared++,
    persist: () => true
  });
  assert.equal(mismatch.ok, false);
  assert.equal(mismatch.reason, 'account_mismatch');
  assert.equal(g.cityGarage[2], undefined);
  assert.equal(cleared, 0);
  assert.equal(IapCatalog.pendingOrders.length, 1);

  const failSave = IapCatalog.recordVerifiedPurchase({
    g,
    productCode: 'mount_dragon',
    expectedOwner: 'u:100',
    currentOwner: 'u:100',
    orderId: 'ord-2',
    clearTrial: () => cleared++,
    persist: () => false
  });
  assert.equal(failSave.ok, false);
  assert.equal(failSave.reason, 'persist_failed');
  assert.equal(g.emberPact, false);
  assert.equal(g.iapOwned.mount_dragon, undefined);
  assert.equal(cleared, 0);

  const storyEvents = [];
  const okDispatch = IapCatalog.recordVerifiedPurchase({
    g,
    productCode: 'air_heli',
    expectedOwner: 'u:100',
    currentOwner: 'u:100',
    clearTrial: () => cleared++,
    onStory: ev => storyEvents.push(ev),
    persist: () => true
  });
  assert.equal(okDispatch.ok, true);
  assert.equal(okDispatch.newlyGranted, true);
  assert.equal(IapCatalog.hasPermanent(g, 'dispatch', 'rig-2'), true);
  assert.equal(Object.keys(g.cityGarage).length, 0);
  assert.deepEqual(storyEvents, []);
  assert.equal(cleared, 1);

  const dup = IapCatalog.recordVerifiedPurchase({
    g,
    productCode: 'air_heli',
    expectedOwner: 'u:100',
    currentOwner: 'u:100',
    onStory: ev => storyEvents.push(ev),
    persist: () => true
  });
  assert.equal(dup.ok, true);
  assert.equal(dup.alreadyOwned, true);
  assert.deepEqual(storyEvents, []);

  // Upgrading/promoting a trial weapon clears lease without downgrading level
  g.unlocked.storm = 4;
  g.leases.storm = Date.now() + 30000;
  assert.equal(IapCatalog.hasPermanent(g, 'weapon', 'storm'), false);
  const gunOk = IapCatalog.recordVerifiedPurchase({
    g,
    productCode: 'gun_storm',
    expectedOwner: 'u:100',
    currentOwner: 'u:100',
    clearTrial: () => cleared++,
    onStory: ev => storyEvents.push(ev),
    persist: () => true
  });
  assert.equal(gunOk.ok, true);
  assert.equal(g.unlocked.storm, 4);
  assert.equal(g.leases.storm, undefined);
  assert.equal(IapCatalog.hasPermanent(g, 'weapon', 'storm'), true);
  assert.deepEqual(storyEvents, ['gun']);
  assert.equal(cleared, 2);

  assert.equal(IapCatalog.buyRmb('weapon', 'pulse').reason, 'blocked');
  assert.equal(IapCatalog.buyRmb('vehicle', 2).reason, 'disabled');
});

test('h5-rewards issues 60s trials, reads legacy 180s without stacking, ignores non-reward states, supports clear, keeps 180s timeout', () => {
  const src = read('tools/h5-rewards.js');
  assert.match(src, /setTimeout\(\(\)=>finish\(false,'广告超时'\),180000\)/);

  const store = new Map();
  let now = 1_000_000;
  let lastCb = null;
  const ctx = {
    window: {
      addEventListener() {},
      park233: { getAccount: () => ({ uid: '42' }) },
      MetaH5Ad: {
        isAdSupport: (_t, cb) => cb({ code: 0, adType: 1, data: 1 }),
        showAd: (_t, cb) => { lastCb = cb; }
      }
    },
    localStorage: {
      getItem: k => (store.has(k) ? store.get(k) : null),
      setItem: (k, v) => store.set(k, String(v)),
      removeItem: k => store.delete(k)
    },
    document: {
      head: { appendChild: el => { if (el.onload) el.onload(); } },
      createElement: () => ({})
    },
    crypto: { getRandomValues: arr => { arr.fill(7); return arr; } },
    Date: { now: () => now },
    setTimeout: () => 1,
    clearTimeout: () => {},
    console
  };
  vm.runInNewContext(src, ctx);

  const pr = ctx.window.parkRewards;
  assert.equal(pr.ready, true);

  let result = null;
  pr.play('weapon', 'storm', (ok, msg) => { result = { ok, msg }; });
  lastCb({ code: 0, adType: 1, data: { type: 1, status: 0 } });
  assert.equal(result, null);
  lastCb({ code: 0, adType: 1, data: { type: 1, status: 3 } });
  assert.equal(result, null);
  lastCb({ code: 0, adType: 1, data: { type: 1, status: 4 } });
  assert.equal(result.ok, true);
  assert.equal(result.msg, '试用已开始 · 1 分钟');
  assert.equal(pr.until('weapon', 'storm'), now + 60000);

  // Clear removes active receipt
  pr.clear('weapon', 'storm');
  assert.equal(pr.until('weapon', 'storm'), 0);

  // Legacy 180s receipt readable read-only, non-stacking
  const legKey = 'park233:reward:u:42:weapon_trial_180:rail';
  store.set(legKey, JSON.stringify({ rewardCode: 'weapon_trial_180', quantity: 180, until: now + 90000 }));
  assert.equal(pr.until('weapon', 'rail'), now + 90000);
  let stacked = false;
  pr.play('weapon', 'rail', () => { stacked = true; });
  assert.equal(stacked, false);
  pr.clear('weapon', 'rail');
  assert.equal(pr.until('weapon', 'rail'), 0);
});

test('beginner economy math stays intact with repriced pulse (300)', () => {
  const pulse = IapCatalog.weapon('pulse').coins;
  assert.equal(pulse, 300);
  // Old growth Ch1+Ch2 = 305 -> buy pulse -> Ch3 +200 => 205
  assert.equal(305 - pulse + 200, 205);
  // Siege new save 100 + Ch1 200 >= 300
  assert.ok(100 + 200 >= pulse);
  // Flag Ch36 gap documented in plan
  assert.ok(116000 + 26400 < IapCatalog.weapon('shell').coins);
});

test('IapCatalog works with park233.getAccount() and strict numeric 0/8/10 codes (never string "0")', async () => {
  const origWindow = globalThis.window;
  const origGuard = globalThis.guard;
  const origPersist = globalThis.persistCareer;
  try {
    IapCatalog._resetLocks();
    const g = { cityGarage: {}, unlocked: {}, leases: {}, iapOwned: {}, emberPact: false };
    globalThis.guard = g;
    globalThis.persistCareer = () => true;

    let payResp = { code: 10 };
    const seenPayArgs = [];
    globalThis.window = {
      park233: {
        getAccount: () => ({ uid: '888', signedIn: true }),
        pay: async args => { seenPayArgs.push(args); return payResp; }
      }
    };
    assert.equal(IapCatalog.rmbEnabled(), true);

    // Cancel (10): no grant
    let done = null;
    IapCatalog.buyRmb('weapon', 'storm', r => { done = r; });
    await new Promise(r => setImmediate(r));
    assert.equal(done.reason, 'cancelled');
    assert.equal(g.unlocked.storm, undefined);
    assert.equal(seenPayArgs[0].price, 200);

    // Failure (8): no grant
    payResp = 8;
    done = null;
    IapCatalog.buyRmb('weapon', 'storm', r => { done = r; });
    await new Promise(r => setImmediate(r));
    assert.equal(done.reason, 'failed');
    assert.equal(g.unlocked.storm, undefined);

    // String "0": MUST NOT grant and MUST keep pending unknown order blocking retries
    payResp = { code: '0' };
    done = null;
    IapCatalog.buyRmb('weapon', 'storm', r => { done = r; });
    await new Promise(r => setImmediate(r));
    assert.equal(done.reason, 'unknown');
    assert.equal(g.unlocked.storm, undefined);
    assert.equal(IapCatalog.buyRmb('weapon', 'storm').reason, 'pending');

    // Numeric 0 on another item: grants and persists
    payResp = 0;
    done = null;
    IapCatalog.buyRmb('weapon', 'rail', r => { done = r; });
    await new Promise(r => setImmediate(r));
    assert.equal(done.ok, true);
    assert.equal(done.newlyGranted, true);
    assert.equal(IapCatalog.hasPermanent(g, 'weapon', 'rail'), true);
    assert.equal(IapCatalog.isRmbSellable('weapon', 'pulse'), false);
    assert.equal(IapCatalog.buyRmb('weapon', 'pulse').reason, 'blocked');
  } finally {
    globalThis.window = origWindow;
    globalThis.guard = origGuard;
    globalThis.persistCareer = origPersist;
    IapCatalog._resetLocks();
  }
});

function paymentSession(){
  let uid='u77', platform='inside', state='ready', result=0, allowed=true;
  const calls=[];
  const ds={
    get status(){return state},
    getAccount:()=>({uid,platform,signedIn:uid!==null}),
    getPlayStatus:()=>({allowed}),
    getSdk:()=>({pay:async info=>{calls.push(info);return result}}),
    refresh:async()=>{state='ready'}
  };
  const ctx={window:{park233:ds}};
  vm.runInNewContext(read('tools/h5-iap.js'),ctx);
  return {
    bridge:ctx.window.parkIap,calls,
    order:{cpOrderId:'p233_test_1',expectedUid:'u77',productCode:'car_2',productName:'保时捷 911 Turbo S',price:600,canStart:()=>true},
    setUid:v=>{uid=v},setPlatform:v=>{platform=v},setResult:v=>{result=v},
    setState:v=>{state=v},setAllowed:v=>{allowed=v}
  }
}

test('233DS reuses the active game login, sends cents once, and accepts only numeric checkout codes',async()=>{
  const p=paymentSession();
  for(const code of [0,8,10]){
    for(const resp of [code,{code}]){
      p.setResult(resp);
      assert.equal((await p.bridge.pay(p.order)).code,code);
    }
  }
  for(const resp of ['0',null,undefined,9,{code:'0'}]){
    p.setResult(resp);
    assert.equal((await p.bridge.pay(p.order)).reason,'unknown_code');
  }
  assert.equal(p.calls[0].price,600);
  assert.equal(p.calls[0].cpOrderId,p.order.cpOrderId);
  assert.equal(p.calls[0].productCode,'car_2');
  assert.equal('canStart' in p.calls[0],false);
  const before=p.calls.length;
  p.setResult(0);
  const first=p.bridge.pay(p.order);
  assert.equal((await p.bridge.pay(p.order)).reason,'PAY_IN_PROGRESS');
  await first;
  assert.equal(p.calls.length,before+1);
});

test('UI sources keep 1-minute ad trials and 233 IAP prices visible while locking live checkout', () => {
  for (const file of [
    'src/online/market.js',
    'src/online/motor-phone.js',
    'src/online/encounters.js',
    'src/panels.js',
    'src/firefriend.js'
  ]) {
    const src = read(file);
    assert.match(src, /试用 1 分钟/, `${file} must keep 1-minute trial copy visible`);
    assert.match(src, /IapCatalog\.lockedLabel\(\)/, `${file} must display locked 233 IAP badge outside logged-in 233`);
    assert.match(src, /rmbEnabled\(\)/, `${file} must gate live checkout to rmbEnabled()`);
    assert.match(src, /订单待核验/, `${file} must distinguish durable pending orders from active checkout`);
  }
  const market = read('src/online/market.js');
  assert.match(market, /iapTag/);
  const build = read('tools/build-h5.mjs');
  assert.doesNotMatch(build, /<script[^>]*mta-h5-api/);
  assert.doesNotMatch(read('tools/h5-iap.js'), /H5MetaApi/);
  assert.match(read('tools/h5-iap.js'), /getSdk\(\)\.pay/);
  assert.match(build, /tools\/h5-iap\.js/);
});

test('P0 regressions: durable orders, persist rollback/reconcile, and account switch protection', async () => {
  const origWindow = globalThis.window;
  const origGuard = globalThis.guard;
  const origOnline = globalThis.Online;
  const origPersist = globalThis.persistCareer;
  try {
    const orderStore = new Map();
    const makeSaves = () => ({
      owner: () => currentOwner,
      readOrders: owner => JSON.parse(orderStore.get(owner) || '[]'),
      writeOrders: (owner, list) => { orderStore.set(owner, JSON.stringify(list)); return true; }
    });
    let currentUid = '101';
    let currentOwner = 'user:101';
    let persistOk = false;
    let payResp = 0;

    const g1 = { profileOwner: 'user:101', cityGarage: {}, unlocked: {}, leases: {}, iapOwned: {}, emberPact: false };
    globalThis.guard = g1;
    globalThis.Online = { persistCareer: () => persistOk, storyEvent: () => {} };
    globalThis.persistCareer = () => { throw new Error('should prefer Online.persistCareer'); };
    globalThis.window = {
      park233: { getAccount: () => ({ uid: currentUid, signedIn: true }), pay: async () => payResp },
      citySaves: makeSaves()
    };

    // 1. persistCareer failure rolls back entitlement and keeps durable persist_failed order
    IapCatalog._resetLocks();
    let done = null;
    IapCatalog.buyRmb('dispatch', 'dragon', r => { done = r; });
    await new Promise(r => setImmediate(r));
    assert.equal(done.ok, false);
    assert.equal(done.reason, 'persist_failed');
    assert.equal(g1.emberPact, false);
    assert.equal(g1.iapOwned.mount_dragon, undefined);
    assert.equal(IapCatalog.orderState('mount_dragon', 'user:101'), 'persist_failed');

    // Simulate reload: _resetLocks() clears RAM, durable order still blocks re-pay
    IapCatalog._resetLocks();
    assert.equal(IapCatalog.isPending('mount_dragon', 'user:101'), true);
    assert.equal(IapCatalog.buyRmb('dispatch', 'dragon').reason, 'pending');

    // reconcilePending retries persist_failed once when storage recovers
    persistOk = true;
    assert.equal(IapCatalog.reconcilePending(g1), true);
    assert.equal(g1.emberPact, true);
    assert.equal(IapCatalog.orderState('mount_dragon', 'user:101'), null);

    // 2. String "0" and number 9 leave durable unknown order blocking re-payment across reloads
    payResp = { code: '0' };
    done = null;
    IapCatalog.buyRmb('weapon', 'storm', r => { done = r; });
    await new Promise(r => setImmediate(r));
    assert.equal(done.reason, 'unknown');
    assert.equal(g1.unlocked.storm, undefined);
    IapCatalog._resetLocks();
    assert.equal(IapCatalog.orderState('gun_storm', 'user:101'), 'unknown');
    assert.equal(IapCatalog.buyRmb('weapon', 'storm').reason, 'pending');

    // Clear unknown order manually, test code 9 also stays unknown
    orderStore.delete('user:101');
    payResp = 9;
    done = null;
    IapCatalog.buyRmb('weapon', 'storm', r => { done = r; });
    await new Promise(r => setImmediate(r));
    assert.equal(done.reason, 'unknown');
    assert.equal(IapCatalog.orderState('gun_storm', 'user:101'), 'unknown');

    // Explicit 8/10 removes pending order so player can retry
    orderStore.delete('user:101');
    payResp = 10;
    done = null;
    IapCatalog.buyRmb('weapon', 'storm', r => { done = r; });
    await new Promise(r => setImmediate(r));
    assert.equal(done.reason, 'cancelled');
    assert.equal(IapCatalog.orderState('gun_storm', 'user:101'), null);

    // 3. Account switch mid-payment must never grant to the new player's guard
    let resolvePay;
    const g2 = { profileOwner: 'user:202', cityGarage: {}, unlocked: {}, leases: {}, iapOwned: {}, emberPact: false };
    globalThis.window.park233.pay = () => new Promise(r => { resolvePay = r; });
    done = null;
    IapCatalog.buyRmb('weapon', 'storm', r => { done = r; });
    // Switch account before payment resolves
    currentUid = '202';
    currentOwner = 'user:202';
    globalThis.guard = g2;
    resolvePay(0);
    await new Promise(r => setImmediate(r));
    assert.equal(done.ok, false);
    assert.equal(done.reason, 'account_mismatch');
    assert.equal(g2.unlocked.storm, undefined);
    assert.equal(g1.unlocked.storm, undefined);
    assert.equal(IapCatalog.orderState('gun_storm', 'user:101'), 'persist_failed');
  } finally {
    globalThis.window = origWindow;
    globalThis.guard = origGuard;
    globalThis.Online = origOnline;
    globalThis.persistCareer = origPersist;
    IapCatalog._resetLocks();
  }
});

test('P0/P1 regressions: h5-iap account switch, parkIap ready=false, bag-full precheck, motor prepare/free delivery, trial promotion, adType check', async () => {
  const p=paymentSession();
  p.setUid('u2');
  const mismatchPay=await p.bridge.pay(p.order);
  assert.equal(mismatchPay.started,false);
  assert.equal(mismatchPay.reason,'account_mismatch');
  p.setUid(null);
  assert.equal(p.bridge.ready,false);
  assert.equal(p.bridge.status,'not_logged_in');
  p.setUid('u77');
  p.setAllowed(false);
  assert.equal(p.bridge.ready,false);
  assert.equal((await p.bridge.pay(p.order)).started,false);
  assert.equal(p.calls.length,0);

  // 2. parkIap present with ready=false must NOT fall back to park233.pay
  const origWindow = globalThis.window;
  const origGuard = globalThis.guard;
  const origPack = globalThis.Pack;
  const origWeaponCell = globalThis.weaponCell;
  try {
    const orderStore = new Map();
    const g = { profileOwner: 'user:5', cityGarage: {}, unlocked: {}, leases: {}, iapOwned: {}, emberPact: false };
    globalThis.guard = g;
    globalThis.window = {
      park233: { getAccount: () => ({ uid: '5', signedIn: true }), pay: async () => 0 },
      parkIap: { ready: false, pay: async () => 0 },
      citySaves: {
        owner: () => 'user:5',
        readOrders: o => JSON.parse(orderStore.get(o) || '[]'),
        writeOrders: (o, l) => { orderStore.set(o, JSON.stringify(l)); return true; }
      }
    };
    IapCatalog._resetLocks();
    assert.equal(IapCatalog.rmbEnabled(), false);
    assert.equal(IapCatalog.buyRmb('vehicle', 2).reason, 'disabled');
    assert.equal(orderStore.size, 0);

    // 3. Bag-full weapon precheck blocks checkout without creating any order
    globalThis.window.parkIap = { ready: true, getAccount: () => ({ uid: '5' }), pay: async () => 0 };
    globalThis.Pack = { canGain: () => false };
    globalThis.weaponCell = k => k === 'nova' ? 'slot-2' : 'path-' + k;
    assert.equal(IapCatalog.buyRmb('weapon', 'storm').reason, 'bag_full');
    assert.equal(orderStore.size, 0);
  } finally {
    globalThis.window = origWindow;
    globalThis.guard = origGuard;
    globalThis.Pack = origPack;
    globalThis.weaponCell = origWeaponCell;
    IapCatalog._resetLocks();
  }

  // 4. Static checks for P1-1, P1-2, P1-3
  assert.match(read('src/screens.js'), /MotorNet\.prepare\(\)/);
  assert.doesNotMatch(read('src/screens.js'), /Solo\.prepare\(\)/);
  assert.match(read('src/motorNet.js'), /prepare:Solo\.prepare/);
  assert.match(read('src/motorNet.js'), /promoteDemo:Solo\.promoteDemo/);
  assert.match(read('src/online/motor-solo.js'), /pendingDelivery/);
  assert.match(read('src/online/motor-solo.js'), /promoteDemo\(style\)/);
  assert.match(read('src/online/motor-phone.js'), /pendingDelivery/);
  assert.match(read('src/fleet.js'), /function clearDispatchTrial/);
  assert.match(read('src/fleet.js'), /dispatchOwned\(guard\|\|libre,idx\)/);

  // 5. h5-rewards rejects wrong adType in isAdSupport callback
  const rewardCtx = {
    window: {
      addEventListener() {},
      park233: { getAccount: () => ({ uid: '42' }) },
      MetaH5Ad: {
        isAdSupport: (_t, cb) => cb({ code: 0, adType: 2, data: 1 }),
        showAd: () => {}
      }
    },
    localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
    document: { head: { appendChild: el => el.onload?.() }, createElement: () => ({}) },
    crypto: { getRandomValues: arr => arr },
    Date,
    setTimeout: () => 1,
    clearTimeout: () => {},
    console
  };
  vm.runInNewContext(read('tools/h5-rewards.js'), rewardCtx);
  assert.equal(rewardCtx.window.parkRewards.ready, false);
});

test('233 clickability fixes: h5-rewards refresh/data variants, h5-iap no_client/refresh, IapCatalog diagnose/promptLocked, and clickable locked UI', async () => {
  // 1. h5-rewards late CHECK_ENV retry via refresh() + CustomEvent + optional adType
  let adSupportCalls = 0;
  let supportResp = { code: 0, adType: 1, data: 0 };
  const dispatched = [];
  const docListeners = new Map();
  class FakeEvent { constructor(type, init) { this.type = type; this.detail = init?.detail; } }
  const rCtx = {
    window: {
      addEventListener() {},
      dispatchEvent: ev => dispatched.push(ev),
      park233: { getAccount: () => ({ uid: '99' }) },
      MetaH5Ad: {
        isAdSupport: (_t, cb) => { adSupportCalls++; cb(supportResp); },
        showAd: () => {}
      }
    },
    CustomEvent: FakeEvent,
    localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
    document: {
      hidden: false,
      addEventListener: (ev, fn) => docListeners.set(ev, fn),
      head: { appendChild: el => el.onload?.() },
      createElement: () => ({})
    },
    crypto: { getRandomValues: arr => arr },
    Date,
    setTimeout: () => 1,
    clearTimeout: () => {},
    console
  };
  vm.runInNewContext(read('tools/h5-rewards.js'), rCtx);
  assert.equal(rCtx.window.parkRewards.ready, false);
  assert.equal(rCtx.window.parkRewards.status, 'unsupported');

  for(const data of [true,'1',null,0]){
    supportResp={code:0,adType:1,data};
    rCtx.window.parkRewards.refresh();
    assert.equal(rCtx.window.parkRewards.ready,false);
  }
  supportResp = { code: 0, data: 1 };
  let probedOk = null;
  rCtx.window.parkRewards.refresh(ok => { probedOk = ok; });
  assert.equal(probedOk, true);
  assert.equal(rCtx.window.parkRewards.ready, true);
  assert.equal(rCtx.window.parkRewards.status, 'ready');
  assert.ok(adSupportCalls >= 2);
  assert.ok(dispatched.some(e => e.type === 'park233-rewards' && e.detail.ready === true));

  const p=paymentSession();
  p.setPlatform('outside');
  assert.equal(p.bridge.status,'no_client');
  assert.equal(p.bridge.ready,false);
  assert.equal((await p.bridge.pay(p.order)).started,false);
  assert.equal(p.calls.length,0);
  p.setPlatform('inside');
  p.setState('init_failed');
  assert.equal(p.bridge.ready,false);
  assert.equal(await p.bridge.refresh(),true);
  assert.equal(p.bridge.status,'ready');

  // 3. IapCatalog.diagnose() & promptLocked()
  const origWindow = globalThis.window;
  const origGuard = globalThis.guard;
  try {
    IapCatalog._resetLocks();
    globalThis.guard = { profileOwner: 'guest', cityGarage: {}, unlocked: {}, leases: {}, iapOwned: {} };

    // Plain web build (no park233 / no parkIap)
    globalThis.window = {};
    assert.equal(IapCatalog.diagnose(globalThis.guard).code, 'no_platform');

    // Non-client MetaX environment
    globalThis.window = { park233: { getAccount: () => ({ uid: null, signedIn: false }) }, parkIap: { ready: false, status: 'no_client' } };
    assert.equal(IapCatalog.diagnose(globalThis.guard).code, 'no_client');

    // Ready client but logged out -> opens 233 login dialog without creating any order
    let openedLogin = 0;
    let noticed = '';
    let redrawn = 0;
    globalThis.window = {
      park233: {
        getAccount: () => ({ uid: null, signedIn: false }),
        openAccountPanel: async () => { openedLogin++; return true; }
      },
      parkIap: { ready: true, status: 'ready', pay: async () => 0 }
    };
    const diag = IapCatalog.promptLocked(m => { noticed = m; }, () => { redrawn++; });
    assert.equal(diag.code, 'not_logged_in');
    assert.equal(diag.action, 'login');
    assert.equal(openedLogin, 1);
    assert.match(noticed, /登录 233 账号/);
    await new Promise(r => setImmediate(r));
    assert.equal(redrawn, 1);
    assert.equal(IapCatalog.pendingOrders.length, 0);
  } finally {
    globalThis.window = origWindow;
    globalThis.guard = origGuard;
    IapCatalog._resetLocks();
  }

  // 4. All 5 UI modules keep .rmbLocked clickable (never disabled/aria-disabled) and invoke probe/prompt helpers
  for (const file of [
    'src/online/market.js',
    'src/online/motor-phone.js',
    'src/online/encounters.js',
    'src/panels.js',
    'src/firefriend.js'
  ]) {
    const src = read(file);
    assert.doesNotMatch(src, /class="[^"]*rmbLocked[^"]*"[^>]*disabled/, `${file} must not block clicks on .rmbLocked`);
    assert.match(src, /rmbLocked/, `${file} must keep .rmbLocked visual class`);
  }
  assert.match(read('src/online/market.js'), /probeAdSupport/);
  assert.match(read('src/online/market.js'), /promptLocked/);
  assert.match(read('src/online/motor-phone.js'), /probeAdSupport/);
  assert.match(read('src/online/motor-phone.js'), /promptLocked/);
  assert.match(read('src/online/encounters.js'), /probeAdSupport/);
  assert.match(read('src/online/encounters.js'), /promptLocked/);
  assert.match(read('src/fleet.js'), /probeAdSupport/);
  assert.match(read('src/fleet.js'), /showFleetIssue/);
  assert.match(read('src/panels.js'), /fleetIssue/);
  assert.match(read('src/panels.js'), /fleetRow/);
  assert.match(read('src/panels.js'), /iap-vehicle-/);
  assert.match(read('src/firefriend.js'), /fleetRow/);
  assert.match(read('src/screens.js'), /promptLocked/);
  assert.match(read('src/screens.js'), /iap-vehicle-/);
  assert.match(read('src/online/career.js'), /park233-account/);
});

test('233DS launch: automatic inside login, manual retry, outside silent session and offline recovery', async()=>{
  const source=read('tools/h5-233ds.js').replace('/*@platform-config*/null','{}');
  async function launch(platform,auto,fail=false){
    const logins=[];
    let loads=0;
    const sdk={
      init:async()=>({platform,canAutoLogin:auto}),onPlayStatusChange(){},
      login:async opts=>{logins.push(opts?.mode||'inside');return {status:'success',userInfo:{uid:'fixture'}}},
      getPlayStatus:()=>({allowed:logins.length>0}),pay:async()=>0
    };
    const window={addEventListener(){},dispatchEvent(){}};
    const document={createElement:()=>({}),head:{appendChild(s){
      loads++;
      if(fail&&loads===1)return s.onerror();
      window['233DS']=sdk;
      s.onload();
    }}};
    const ctx={window,document,console:{warn(){}},setTimeout,clearTimeout,Promise};
    vm.runInNewContext(source,ctx);
    vm.runInNewContext(read('tools/h5-iap.js'),ctx);
    await window.park233.ready;
    return {...window,logins};
  }
  const inside=await launch('inside',true);
  assert.deepEqual(inside.logins,['inside']);
  assert.equal(inside.parkIap.ready,true);
  const manual=await launch('inside',false);
  assert.equal(manual.parkIap.status,'not_logged_in');
  assert.equal(await manual.park233.openAccountPanel(),true);
  assert.equal(manual.parkIap.ready,true);
  const outside=await launch('outside',true);
  assert.deepEqual(outside.logins,['silent']);
  assert.equal(outside.parkIap.ready,false);
  assert.equal((await launch('outside',false)).logins.length,0);
  const failed=await launch('inside',true,true);
  assert.equal(failed.parkIap.status,'init_failed');
  assert.equal(await failed.parkIap.refresh(),true);
});

test('retries the ad script after network failure, only plays on the next explicit request',()=>{
  let attempts=0,plays=0,callback;
  const entries=new Map(),window={addEventListener(){}};
  const ctx={window,console,crypto:globalThis.crypto,setTimeout,clearTimeout,
    localStorage:{getItem:k=>entries.get(k),setItem:(k,v)=>entries.set(k,v),removeItem:k=>entries.delete(k)},
    document:{createElement:()=>({}),head:{appendChild(s){
      if(++attempts===1)return s.onerror();
      window.MetaH5Ad={isAdSupport:(t,f)=>f({code:0,data:1}),showAd:(t,f)=>{plays++;callback=f}};
      s.onload()
    }}}
  };
  vm.runInNewContext(read('tools/h5-rewards.js'),ctx);
  const ad=window.parkRewards;
  assert.equal(ad.ready,false);
  ad.refresh();
  assert.equal(attempts,2);
  assert.equal(ad.ready,true);
  assert.equal(plays,0);
  for(const status of [-1,1,2,99,'4']){
    ad.play('weapon','storm',()=>{});
    callback({code:0,adType:1,data:{type:1,status}});
    assert.equal(ad.until('weapon','storm'),0);
  }
  ad.play('vehicle','rig-2',()=>{});
  ad.play('vehicle','rig-2',()=>{});
  assert.equal(plays,6);
  callback({code:0,adType:1,data:{type:1,status:4}});
  assert.ok(ad.until('vehicle','rig-2')>Date.now());
  assert.equal(entries.size,1);
});

test('ad script reconnects once on resume or network recovery without starting a video',()=>{
  for(const event of ['online','resume']){
    let attempts=0,plays=0;
    const hooks={},listen=(name,fn)=>{hooks[name]=fn};
    const window={addEventListener:listen};
    const document={addEventListener:listen,createElement:()=>({}),head:{appendChild(s){
      if(++attempts===1)return s.onerror();
      window.MetaH5Ad={isAdSupport:(t,f)=>f({code:0,data:1}),showAd:()=>plays++};
      s.onload()
    }}};
    vm.runInNewContext(read('tools/h5-rewards.js'),{window,document,setTimeout,clearTimeout});
    assert.equal(window.parkRewards.status,'unavailable');
    hooks[event]();
    hooks.online();
    hooks.resume();
    assert.equal(window.parkRewards.ready,true);
    assert.equal(attempts,2);
    assert.equal(plays,0);
  }
});

test('late native success after the UI deadline is still delivered once and the original order is released',async()=>{
  const ledger=new Map();
  let resolvePay,timeout,writes=0;
  const ctx={
    guard:{profileOwner:'user:fixture',unlocked:{},leases:{}},
    window:{
      park233:{getAccount:()=>({uid:'fixture',signedIn:true})},
      parkIap:{ready:true,pay:()=>new Promise(r=>{resolvePay=r})},
      citySaves:{owner:()=> 'user:fixture',readOrders:o=>ledger.get(o)||[],writeOrders:(o,v)=>{ledger.set(o,v);return true}}
    },
    Online:{persistCareer:()=>{writes++;return true}},
    setTimeout:fn=>{timeout=fn;return 1},clearTimeout(){},crypto:globalThis.crypto
  };
  const c=vm.runInNewContext(read('src/online/iap-catalog.js')+';IapCatalog',ctx);
  let result;
  const req=c.buyRmb('weapon','storm',res=>{result=res});
  timeout();
  assert.equal(c.orderState('gun_storm'),'unknown');
  assert.equal(c.buyRmb('weapon','storm').reason,'pending');
  resolvePay({code:0,orderId:req.cpOrderId});
  await new Promise(r=>setImmediate(r));
  assert.equal(result.ok,true);
  assert.equal(writes,1);
  assert.equal(c.loadOrders().length,0);
  assert.equal(c.buyRmb('weapon','storm').alreadyOwned,true);
});
test('three 600 fen studio entitlements persist independently and roll back on failure',()=>{
 const g={};
 for(const p of IapCatalog.STUDIO){
  assert.equal(p.fen,600);
  const grant=persist=>IapCatalog.recordVerifiedPurchase({g,productCode:p.productCode,persist});
  assert.equal(grant(()=>false).ok,false);
  assert.equal(IapCatalog.isOwned(g,p.id),false);
  assert.equal(grant(()=>true).ok,true);
  assert.equal(IapCatalog.hasPermanent(g,'studio',p.id),true);
  assert.equal(grant(()=>true).alreadyOwned,true)
 }
 assert.equal(g.cityGarage,undefined);assert.equal(g.unlocked,undefined)
});
test('salary video consumes only a complete reward once and rejects a changed account',()=>{
 let cb,uid=1;
 const w={addEventListener(){},park233:{getAccount:()=>({uid})},MetaH5Ad:{isAdSupport:(_,f)=>f({code:0,data:1}),showAd:(_,f)=>cb=f}};
 vm.runInNewContext(read('tools/h5-rewards.js'),{window:w,document:{},setTimeout,clearTimeout});
 const outcomes=[],play=()=>w.parkRewards.wage(ok=>outcomes.push(ok));
 const status=status=>cb({code:0,adType:1,data:{type:1,status}});
 play();status(0);status(3);assert.deepEqual(outcomes,[]);
 status(4);status(4);play();status(1);play();status(2);play();uid++;status(4);
 assert.deepEqual(outcomes,[true,false,false,false])
});
