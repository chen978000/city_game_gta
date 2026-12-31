import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const read = rel => fs.readFileSync(path.join(root, rel), 'utf8');
const IapCatalog = require(path.join(root, 'src/online/iap-catalog.js'));

test('33-item unified catalog: exact counts, unique codes, prices, sport union, and pulse/rapid blocked', () => {
  const all = IapCatalog.allProducts();
  assert.equal(IapCatalog.VEHICLES.length, 20);
  assert.equal(IapCatalog.DISPATCH.length, 3);
  assert.equal(IapCatalog.WEAPONS.length, 12);
  assert.equal(all.length, 33);

  const codes = new Set(all.map(p => p.productCode));
  assert.equal(codes.size, 33);

  for (const p of all) {
    assert.equal(p.fen, p.yuan * 100, `fen mismatch for ${p.productCode}`);
    assert.ok(p.yuan > 0 && Number.isInteger(p.fen));
  }

  assert.deepEqual([...IapCatalog.SPORT_STYLES].sort((a, b) => a - b), [2, 5, 6, 28, 29]);
  for (const style of [2, 5, 6, 28, 29]) {
    const v = IapCatalog.vehicle(style);
    assert.ok(v && v.sport && v.yuan === 6 && v.fen === 600);
  }

  assert.equal(IapCatalog.isRmbSellable('weapon', 'pulse'), false);
  assert.equal(IapCatalog.isRmbSellable('weapon', 'rapid'), false);
  assert.equal(IapCatalog.weapon('pulse').coins, 300);
  assert.equal(IapCatalog.weapon('rapid').coins, 4800);
  assert.equal(IapCatalog.weapon('shell').coins, 399600);
  assert.equal(IapCatalog.weapon('nova').coins, 1493000);
  assert.equal(IapCatalog.vehicle(15).name, '保时捷 Bike RS');
  assert.equal(IapCatalog.vehicle(16).name, '宝马 CE 04');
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
        isAdSupport: (_t, cb) => cb({ code: 0, data: 1 }),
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

    // String "0": MUST NOT grant
    payResp = { code: '0' };
    done = null;
    IapCatalog.buyRmb('weapon', 'storm', r => { done = r; });
    await new Promise(r => setImmediate(r));
    assert.equal(done.reason, 'unknown');
    assert.equal(g.unlocked.storm, undefined);

    // Numeric 0: grants and persists
    payResp = 0;
    done = null;
    IapCatalog.buyRmb('weapon', 'storm', r => { done = r; });
    await new Promise(r => setImmediate(r));
    assert.equal(done.ok, true);
    assert.equal(done.newlyGranted, true);
    assert.equal(IapCatalog.hasPermanent(g, 'weapon', 'storm'), true);
    assert.equal(IapCatalog.isRmbSellable('weapon', 'pulse'), false);
    assert.equal(IapCatalog.buyRmb('weapon', 'pulse').reason, 'blocked');
  } finally {
    globalThis.window = origWindow;
    globalThis.guard = origGuard;
    globalThis.persistCareer = origPersist;
    IapCatalog._resetLocks();
  }
});

test('tools/h5-iap.js wraps official H5MetaApi with strict numeric codes and no fake payment', async () => {
  const src = read('tools/h5-iap.js').replace('/*@platform-config*/null', JSON.stringify({ appKey: 'ak', cpId: 'cp' }));
  let sdkResp = { code: 0 };
  const calls = [];
  const ctx = {
    window: {
      H5MetaApi: {
        init: async (a, b) => { calls.push(['init', a, b]); },
        login: async () => { calls.push(['login']); return { uid: 'u77', userName: 'Tester' }; },
        pay: async info => { calls.push(['pay', info]); return sdkResp; }
      }
    },
    crypto: { getRandomValues: arr => { arr.fill(0xab); return arr; } },
    setInterval,
    clearInterval,
    Date,
    Promise,
    console
  };
  vm.runInNewContext(src, ctx);
  await ctx.window.parkIap.readyPromise;
  assert.equal(ctx.window.parkIap.ready, true);

  const ok = await ctx.window.parkIap.pay({ productCode: 'car_2', productName: '保时捷 911 Turbo S', price: 600 });
  assert.equal(ok.code, 0);
  assert.ok(ok.orderId.startsWith('p233_'));

  sdkResp = 10;
  const cancel = await ctx.window.parkIap.pay({ productCode: 'car_2', productName: '保时捷 911 Turbo S', price: 600 });
  assert.equal(cancel.code, 10);

  sdkResp = '0';
  const badStr = await ctx.window.parkIap.pay({ productCode: 'car_2', productName: '保时捷 911 Turbo S', price: 600 });
  assert.equal(badStr.code, -1);
  assert.equal(badStr.reason, 'unknown_code');

  assert.equal(calls[0][0], 'init');
  assert.equal(calls[1][0], 'login');
  assert.equal(calls[2][1].price, 600);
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
    assert.match(src, /233 内购/, `${file} must display locked 233 IAP badge outside logged-in 233`);
    assert.match(src, /rmbEnabled\(\)/, `${file} must gate live checkout to rmbEnabled()`);
  }
  const market = read('src/online/market.js');
  assert.match(market, /iapTag/);
  const build = read('tools/build-h5.mjs');
  assert.match(build, /mta-h5-api\.js/);
  assert.match(build, /tools\/h5-iap\.js/);
});

