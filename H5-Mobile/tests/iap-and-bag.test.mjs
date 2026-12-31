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
