import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const root = path.resolve(import.meta.dirname, '..');
const BackdropDismiss = require(path.join(root, 'src/ui/backdrop-dismiss.js'));

function extractIifeSource(filePath, constName) {
  const src = fs.readFileSync(filePath, 'utf8');
  const start = src.indexOf(`const ${constName}=`);
  assert.ok(start >= 0, `Missing ${constName} in ${filePath}`);
  return src.slice(start);
}

test('CSS custom properties with dvh/svh are guarded by @supports and never duplicated by phoneCSS', () => {
  const stylesDir = path.join(root, 'src/ui/styles');
  const cssFiles = fs.readdirSync(stylesDir).filter(f => f.endsWith('.css'));

  for (const file of cssFiles) {
    const css = fs.readFileSync(path.join(stylesDir, file), 'utf8');
    let stripped = '';
    let i = 0;
    while (i < css.length) {
      if (css.startsWith('@supports (height:100dvh){', i) || css.startsWith('@supports(height:100dvh){', i)) {
        let depth = 0;
        const brace = css.indexOf('{', i);
        i = brace;
        do {
          if (css[i] === '{') depth++;
          else if (css[i] === '}') depth--;
          i++;
        } while (i < css.length && depth > 0);
      } else {
        stripped += css[i++];
      }
    }
    const unguardedVarDvh = stripped.match(/--[\w-]+\s*:[^;{}]*\d[dsl]vh\b/g);
    assert.equal(unguardedVarDvh, null, `${file} has unguarded dvh/svh custom property: ${unguardedVarDvh}`);
  }

  const buildSrc = fs.readFileSync(path.join(root, 'tools/build-h5.mjs'), 'utf8');
  const match = buildSrc.match(/function phoneCSS\(_, css\)\s*\{[\s\S]*?\n\}/);
  assert.ok(match, 'phoneCSS helper found in build-h5.mjs');
  const sandbox = { transformSync: code => ({ code }), target: ['chrome80'] };
  vm.runInNewContext(`${match[0]}; this.phoneCSS = phoneCSS;`, sandbox);

  const phoneCss = fs.readFileSync(path.join(stylesDir, 'phone.css'), 'utf8');
  const transformed = sandbox.phoneCSS('', phoneCss);
  assert.doesNotMatch(transformed, /--[\w-]+\s*:[^;{}]*vh\s*;\s*--[\w-]+\s*:[^;{}]*[dsl]vh/);
  const boxTransformed = sandbox.phoneCSS('', '.box{max-height:calc(100dvh - 28px)}');
  assert.match(boxTransformed, /max-height:calc\(100vh - 28px\);\s*max-height:calc\(100dvh - 28px\)/);

  const motorSrc = fs.readFileSync(path.join(root, 'src/online/motor-phone.js'), 'utf8');
  assert.match(motorSrc, /@media\(max-height:570px\)/);
  assert.match(motorSrc, /@media\(max-height:430px\)/);
});

test('loot.js marks all monster drops as monsterDrop so pickups do not switch held item', () => {
  const src = fs.readFileSync(path.join(root, 'src/loot.js'), 'utf8');
  const gainCalls = [];
  const cargo = [];
  const guard = {
    dropID: 0,
    level: 2,
    xp: 0,
    gained: 0,
    xpFlash: 0,
    kills: 1,
    kinds: { web: 1 },
    unlocked: { pulse: 1, rapid: 1 },
    found: {},
    firstAid: 0,
    kit: { items: {}, wear: {}, rev: 1 },
    roll: 12345,
    packOrder: 0,
    pickFor: 0,
    pickPriority: 0,
    bloom: 0
  };
  const ctx = {
    guard,
    cargo,
    vehicle: null,
    player: { x: 0, y: 0, z: 0 },
    sim: 1,
    touchUI: true,
    max: Math.max,
    min: Math.min,
    floor: Math.floor,
    round: Math.round,
    ceil: Math.ceil,
    sin: Math.sin,
    abs: Math.abs,
    clamp: (v, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, v)),
    rr: () => 0,
    groundAt: () => 0,
    tone: () => {},
    sfx: () => {},
    floatLabel: () => {},
    syncUI: () => {},
    plusLife: () => {},
    hexColor: () => '#fff',
    collectBlueprint: () => { guard.firstAid++; return '急救包'; },
    ItemGrade: { hud: () => '#fff', cargo: () => 1 },
    Online: { active: false, saveSoon: () => {}, spendSolo: () => {} },
    OutfitData: { catalog: { canvas: { slot: 'top' } } },
    Pack: {
      canGain: () => true,
      gained: (g, id, shopShortcut, autoFocus) => {
        gainCalls.push({ id, shopShortcut, autoFocus });
        return false;
      },
      itemName: k => k,
      shortcut: () => '按键'
    },
    items: { firstAid: ['急救包', 0xffffff], xp: ['经验', 0xffffff], gear: ['装备', 0xffffff], planV: ['蓝图', 0xffffff], support: ['载具', 0xffffff], crown: ['王冠', 0xffffff], med: ['补给', 0xffffff] },
    fauna: { web: ['蜘蛛', 100, 4, 1, 1, 1, 0, 10] },
    rigs: []
  };
  const endIdx = src.indexOf('function tickCargo(');
  vm.runInNewContext(`${src.slice(0, endIdx)}\nthis.exported = { dropAt, issueGear, collect };`, ctx);

  const aidDrop = ctx.exported.dropAt({ x: 1, y: 0, z: 1, kind: 'web', top: 100 }, 'firstAid', 1);
  assert.equal(aidDrop.monsterDrop, true);
  ctx.exported.collect(aidDrop);
  assert.equal(gainCalls.at(-1).autoFocus, false);

  const gearDrop = ctx.exported.issueGear({ x: 2, y: 0, z: 2, kind: 'web', top: 100 }, 'web', 3);
  assert.equal(gearDrop.monsterDrop, true);
  ctx.exported.collect(gearDrop);
  assert.equal(gainCalls.at(-1).autoFocus, false);

  const localCrate = ctx.exported.dropAt({ x: 3, y: 0, z: 3 }, 'firstAid', 1);
  localCrate.local = true;
  assert.notEqual(localCrate.monsterDrop, true);
  ctx.exported.collect(localCrate);
  assert.equal(gainCalls.at(-1).autoFocus, true);
});

test('orbteam.js prize orbs and monster captures never auto-switch held slot', () => {
  const src = extractIifeSource(path.join(root, 'src/orbteam.js'), 'OrbTeam');
  const gainCalls = [];
  const guard = { slot: 0, orbMode: true, orbVersion: 0, waveKills: 0, orbFound: false };
  const ctx = {
    guard,
    vehicle: null,
    player: { x: 0, y: 0, z: 0 },
    hazards: [],
    monsters: [],
    cars: [],
    buddy: null,
    clearPath: () => true,
    now: 10,
    max: Math.max,
    min: Math.min,
    abs: Math.abs,
    floor: Math.floor,
    hypot: Math.hypot,
    sin: Math.sin,
    cos: Math.cos,
    clamp: v => v,
    V: (x = 0, y = 0, z = 0) => {
      const vec = {
        x, y, z,
        clone: () => ctx.V(vec.x, vec.y, vec.z),
        sub: o => { vec.x -= o.x; vec.y -= o.y; vec.z -= o.z; return vec; },
        length: () => Math.hypot(vec.x, vec.y, vec.z),
        normalize: () => { const l = vec.length() || 1; vec.x /= l; vec.y /= l; vec.z /= l; return vec; }
      };
      return vec;
    },
    window: {},
    Online: { active: false, notice: () => {} },
    Pack: {
      canGain: () => true,
      gained: (g, id, shopShortcut, autoFocus) => {
        gainCalls.push({ id, shopShortcut, autoFocus });
      },
      refresh: () => {},
      saveBelt: () => {}
    },
    OrbWild: {
      describe: () => ({ id: 'web', name: '蜘蛛' }),
      capture: () => true,
      release: () => {},
      exposed: () => true
    },
    Partners: {
      describe: () => ({ key: 'p1' }),
      capture: () => ({ id: 'p1', name: '路人' }),
      hide: () => {},
      restore: () => {}
    },
    CityLife: { pet: { orbs: { sync: () => {} } } },
    MotorNet: {},
    SchoolGuard: { hint: () => {}, intercept: () => false },
    Firefriend: { summon: () => {} },
    toast: () => {},
    flash: () => {},
    sfx: () => {},
    ring: () => {},
    terrainDeck: () => 0,
    mix: (a, b, t) => a + (b - a) * t,
    scanRay: () => ({}),
    say: () => {},
    wound: () => {},
    base: () => {}
  };
  const instrumented = src.replace(
    'return {get count(){return count}',
    'return {__collect:collect,__catchAt:catchAt,__result:result,__slots:slots,get count(){return count}'
  );
  vm.runInNewContext(`${instrumented}\nthis.OrbTeam = OrbTeam;`, ctx);

  ctx.OrbTeam.__collect({ x: 0, y: 0, z: 0, prize: true });
  assert.equal(gainCalls.at(-1).id, 'orb-empty');
  assert.equal(gainCalls.at(-1).autoFocus, false);

  ctx.OrbTeam.__collect({ x: 0, y: 0, z: 0, prize: false });
  assert.equal(gainCalls.at(-1).autoFocus, true);

  vm.runInNewContext('Math.random = () => 0;', ctx);
  const enemy = { id: 'm1', x: 0, y: 0, z: 0, top: 50, hp: 10 };
  ctx.monsters.push(enemy);
  ctx.OrbTeam.__catchAt({ type: 'enemy', n: enemy }, { x: 0, y: 0, z: 0 });
  assert.equal(gainCalls.at(-1).autoFocus, false);

  ctx.OrbTeam.__catchAt({ type: 'person', origin: { x: 0, y: 0, z: 0 }, identity: 'id1', person: { key: 'p1' }, n: { id: 'p1', rn: 'id1', x: 0, y: 0, z: 0 } }, { x: 0, y: 0, z: 0 });
  assert.equal(gainCalls.at(-1).autoFocus, true);
});

test('AutoEquip stores noSwitch monster drops into inventory without switching current weapon', () => {
  const src = extractIifeSource(path.join(root, 'src/gameplay/combat/auto-equip.js'), 'AutoEquip');
  const gainCalls = [];
  const notices = [];
  const guard = {
    hp: 100,
    ended: false,
    slot: 0,
    path: 'pulse',
    clip: 12,
    unlocked: { pulse: 1 },
    packCells: ['slot-4', 'path-pulse', null, null, null, null, null, null, null, null, 'path-storm'],
    kit: { items: {} },
    reserveAmmo: {},
    packOrder: 0,
    gear: { name: '微光手枪' }
  };
  const ctx = {
    guard,
    paused: false,
    gate: '',
    director: false,
    vehicle: null,
    race: null,
    player: { stool: null },
    cool: 0,
    handFire: false,
    fireKey: false,
    pressing: null,
    tool: 0,
    lifting: 0,
    max: Math.max,
    arsenal: { storm: { names: ['风暴突击步枪'] }, pulse: { names: ['微光手枪'] } },
    Online: { active: true, connected: true, arena: false, me: { activity: null }, notice: m => notices.push(m) },
    FieldNet: { ammo: () => 30, empty: () => false, select: () => {} },
    OutfitData: { catalog: {} },
    Pack: {
      gained: (g, id, shopShortcut, autoFocus) => {
        gainCalls.push({ id, shopShortcut, autoFocus });
        return autoFocus;
      },
      placeGain: () => {},
      heldStatus: (g, id) => ['', id]
    },
    syncUI: () => {}
  };
  vm.runInNewContext(`${src}\nthis.AutoEquip = AutoEquip;`, ctx);

  ctx.AutoEquip.request('drop-1', 1.2, true);
  ctx.AutoEquip.pickup({ id: 'drop-1', kind: 'gun', key: 'storm' });
  guard.unlocked.storm = 1;
  ctx.AutoEquip.inventory();

  assert.equal(gainCalls.length, 1);
  assert.deepEqual(gainCalls[0], { id: 'path-storm', shopShortcut: false, autoFocus: false });
  assert.equal(guard.path, 'pulse');
  assert.match(notices[0], /风暴突击步枪/);
  assert.doesNotMatch(notices[0], /切换/);
});

test('BackdropDismiss closes dismissable modals with <=7px click and protects drags and critical sheets', () => {
  assert.equal(BackdropDismiss.resolveSheetDismiss({ gate: 'home', hidden: false }), null);
  assert.equal(BackdropDismiss.resolveSheetDismiss({ gate: 'result', hidden: false }), null);
  assert.equal(BackdropDismiss.resolveSheetDismiss({ gate: 'zresult', hidden: false }), null);
  assert.equal(BackdropDismiss.resolveSheetDismiss({ gate: 'zhouse', hidden: false }), null);
  assert.equal(BackdropDismiss.resolveSheetDismiss({ gate: 'pause', hidden: false, awaitStart: true, hasJoinOnline: true, pausePage: 'main' }), null);

  assert.deepEqual(
    BackdropDismiss.resolveSheetDismiss({ gate: 'pause', hidden: false, awaitStart: true, hasJoinOnline: true, pausePage: 'settings' }),
    { type: 'menu', target: 'main' }
  );
  assert.deepEqual(
    BackdropDismiss.resolveSheetDismiss({ gate: 'pause', hidden: false, awaitStart: false, isZombie: false }),
    { type: 'resumeGame' }
  );
  assert.deepEqual(
    BackdropDismiss.resolveSheetDismiss({ gate: 'cup', hidden: false }).selectors.slice(0, 4),
    ['[data-netrace="go"]', '[data-wakecup="resume"]', '[data-cup="continue"]', '[data-stage="continue"]']
  );

  const listeners = new Map();
  const backdropEl = {
    getBoundingClientRect: () => ({ left: 100, top: 100, right: 300, bottom: 260, width: 200, height: 160 }),
    addEventListener: (t, fn) => {
      if (!listeners.has(t)) listeners.set(t, []);
      listeners.get(t).push(fn);
    }
  };
  const emit = (t, ev) => { for (const fn of listeners.get(t) || []) fn(ev); };

  assert.equal(BackdropDismiss.isDialogBackdrop(backdropEl, { target: backdropEl, clientX: 50, clientY: 50, detail: 1 }), true);
  assert.equal(BackdropDismiss.isDialogBackdrop(backdropEl, { target: backdropEl, clientX: 150, clientY: 150, detail: 1 }), false);

  let closed = 0;
  BackdropDismiss.bind(backdropEl, e => BackdropDismiss.isDialogBackdrop(backdropEl, e), () => { closed++; });

  emit('pointerdown', { target: backdropEl, pointerId: 1, isPrimary: true, button: 0, clientX: 40, clientY: 40 });
  emit('pointermove', { target: backdropEl, pointerId: 1, clientX: 52, clientY: 40 });
  emit('click', { target: backdropEl, button: 0, detail: 1, clientX: 52, clientY: 40 });
  assert.equal(closed, 0);

  emit('pointerdown', { target: backdropEl, pointerId: 2, isPrimary: true, button: 0, clientX: 40, clientY: 40 });
  emit('pointerup', { target: backdropEl, pointerId: 2, clientX: 43, clientY: 42 });
  emit('click', { target: backdropEl, button: 0, detail: 1, clientX: 43, clientY: 42 });
  assert.equal(closed, 1);
});

test('main entry screen boots into showHome with requested copy and restores HUD on play', () => {
  const runSrc = fs.readFileSync(path.join(root, 'src/run.js'), 'utf8');
  assert.match(runSrc, /if\(!Online\.hosted\)\{StreetStart\.game\(\);showHome\(true\)\}/);

  const wavesSrc = fs.readFileSync(path.join(root, 'src/waves.js'), 'utf8');
  assert.match(wavesSrc, /title:'休闲'/);
  assert.match(wavesSrc, /title:'标准'/);
  assert.match(wavesSrc, /title:'困难'/);
  assert.match(wavesSrc, /function showHome\(prebuilt=false\)/);
  assert.match(wavesSrc, /eraseRun\(prebuilt\)/);
  assert.match(wavesSrc, /document\.body\.classList\.remove\('inHome'\);\$\('hud'\)\.hidden=false;/);

  const panelsSrc = fs.readFileSync(path.join(root, 'src/panels.js'), 'utf8');
  const start = panelsSrc.indexOf('function homeScreen()');
  const end = panelsSrc.indexOf('let fleetTrialTimer=', start);
  assert.ok(start >= 0 && end > start);

  let rendered = '';
  const ctx = {
    openSheet: (mode, html) => { assert.equal(mode, 'home'); rendered = html; },
    levels: [{ title: '休闲' }, { title: '标准' }, { title: '困难' }],
    difficulty: 1,
    glyph: () => '<svg></svg>',
    window: { parkLanguage: { en: false } }
  };
  vm.runInNewContext(`${panelsSrc.slice(start, end)}\nhomeScreen();`, ctx);

  assert.match(rendered, /<span>GTA行动：丧尸\+1<\/span><small>开放世界<\/small>/);
  assert.match(rendered, /自由都市 · 无限可能　\/　SEASON 01/);
  assert.match(rendered, /GTA行动：<span>丧尸\+1<\/span>/);
  assert.match(rendered, /打工赚钱、飙车竞速、吃火锅、买房建家。<br>开飞机、骑巨龙、激战丧尸，这座城市由你做主！/);
  assert.match(rendered, />休闲<\/button>/);
  assert.match(rendered, />标准<\/button>/);
  assert.match(rendered, />困难<\/button>/);
  assert.match(rendered, />开始游戏 <small>ENTER<\/small>/);
  assert.match(rendered, />.*海洋探险<\/button>/);
  assert.match(rendered, />.*火力全开<\/button>/);
  assert.match(rendered, />.*丧尸围城<\/button>/);
  assert.match(rendered, />.*玩法演示<\/button>/);
  assert.match(rendered, />.*城市导览<\/button>/);
  assert.doesNotMatch(rendered, /42 s/);
  assert.doesNotMatch(rendered, /76 站/);
  assert.match(rendered, /自由探索　\/　百变载具　·　城市生活　·　末日生存/);
  assert.match(rendered, /终极挑战 <strong>烬羽 · 天龙<\/strong>/);
});

