// Playable single-player crime campaign 《全城就这一辆》 runtime controller.
// Lives inside Online closure so it shares soloUser/spendSolo/persistCareer/storyBoard cleanly.
const CrimeStory = (() => {
  let run = null;           // active mission session state (never persisted raw meshes)
  let hudEl = null;
  let subEl = null;
  let curtainEl = null;
  let curtainTimer = 0;
  let subStamp = '';
  let hudStamp = '';
  let subBottom = -1;
  let beaconRing = null;
  let beaconBeam = null;
  let sharedConeGeo = null;
  let sharedBandGeo = null;
  let sharedConeMat = null;
  let sharedStripeMat = null;
  const spawnedCars = [];
  const spawnedProps = [];
  let skillBoost = 0;
  let skillCD = 0;
  let towCar = null;
  let rivalCar = null;
  let escortCar = null;
  let goldCar = null;
  let policeCar = null;
  let savedLook = null;

  function state(g = guard) {
    return CrimeStoryData.ensureCampaign(g);
  }

  function active() {
    return !!run && !!guard && !me && !inArena && !guard.zombie;
  }

  function ensureUI() {
    if (!hudEl) {
      hudEl = document.createElement('div');
      hudEl.id = 'crimeHud';
      hudEl.hidden = true;
      hudEl.onclick = e => {
        const b = e.target.closest('button');
        if (!run) return;
        bootSound();
        if (!b) {
          if (e.target.closest('.crInfo')) {
            const st = currentStage();
            if (st) {
              const spot = CrimeStoryData.resolveStageSpot(run.chapter.id, st, state());
              locate({ x: spot.x, z: spot.z }, st.label);
            }
          }
          return;
        }
        if (b.dataset.cr === 'skill') triggerAbility();
        else if (b.dataset.cr === 'board') openBoard(run.chapter.num - 1);
        else if (b.dataset.cr === 'exit') exit(true);
      };
      document.body.append(hudEl);
    }
    if (!subEl) {
      subEl = document.createElement('div');
      subEl.id = 'crimeSub';
      subEl.hidden = true;
      subEl.onclick = e => {
        const b = e.target.closest('button');
        if (!b || !run) return;
        bootSound();
        if (b.dataset.cr === 'act') completeActionStage();
        else if (b.dataset.cr === 'choice') chooseOption(b.dataset.choice);
        else if (b.dataset.cr === 'paint') cycleGoldPaint();
        else if (b.dataset.cr === 'next') startChapter(b.dataset.next);
        else if (b.dataset.cr === 'finish') exit(true);
      };
      document.body.append(subEl);
    }
    if (!curtainEl) {
      curtainEl = document.createElement('div');
      curtainEl.id = 'crimeCurtain';
      curtainEl.hidden = true;
      document.body.append(curtainEl);
    }
  }

  function placeSub() {
    if (!subEl || subEl.hidden) return;
    const vh = window.innerHeight || 0;
    if (!vh) return;
    const base = vh <= 440 ? 78 : (window.innerWidth <= 600 ? 172 : 124);
    let desired = base;
    const belt = $('belt');
    if (belt) {
      const br = belt.getBoundingClientRect();
      if (br.width > 0 && br.height > 0 && br.top < vh && br.bottom > 0) {
        desired = max(desired, ceil(vh - br.top + 12));
      }
    }
    const hudBottom = hudEl && !hudEl.hidden ? ceil(hudEl.getBoundingClientRect().bottom + 8) : 52;
    const maxBottom = vh - hudBottom - (subEl.offsetHeight || 86);
    const next = maxBottom >= desired ? desired : max(64, maxBottom);
    if (next !== subBottom) {
      subBottom = next;
      subEl.style.bottom = next + 'px';
    }
  }

  function ensureBeacon() {
    if (beaconRing && beaconBeam) return true;
    const ringGeo = new T.CylinderGeometry(5.2, 5.2, 0.25, 24, 1, true);
    const ringMat = new T.MeshBasicMaterial({ color: 0xffca3a, transparent: true, opacity: 0.85, side: T.DoubleSide });
    beaconRing = new T.Mesh(ringGeo, ringMat);
    const beamGeo = new T.CylinderGeometry(0.95, 2.2, 24, 12, 1, true);
    const beamMat = new T.MeshBasicMaterial({ color: 0xffca3a, transparent: true, opacity: 0.2, side: T.DoubleSide, depthWrite: false });
    beaconBeam = new T.Mesh(beamGeo, beamMat);
    beaconRing.visible = false;
    beaconBeam.visible = false;
    scene.add(beaconRing, beaconBeam);
    return true;
  }

  function placeBeacon(x, z, colorHex = 0xffca3a) {
    ensureBeacon();
    const y = max(0, groundAt(x, z));
    beaconRing.position.set(x, y + 0.25, z);
    beaconBeam.position.set(x, y + 12, z);
    beaconRing.material.color.setHex(colorHex);
    beaconBeam.material.color.setHex(colorHex);
    beaconRing.visible = true;
    beaconBeam.visible = true;
  }

  function hideBeacon() {
    if (beaconRing) beaconRing.visible = false;
    if (beaconBeam) beaconBeam.visible = false;
  }

  function flashCurtain(title, sub) {
    ensureUI();
    curtainEl.innerHTML = '<div><b>' + esc(title) + '</b><small>' + esc(sub || '') + '</small></div>';
    curtainEl.hidden = false;
    curtainEl.style.animation = 'none';
    void curtainEl.offsetWidth;
    curtainEl.style.animation = '';
    clearTimeout(curtainTimer);
    curtainTimer = setTimeout(() => { curtainEl.hidden = true; }, 950);
  }

  function clearSpawned() {
    if (vehicle && spawnedCars.includes(vehicle)) {
      vehicle = null;
      restorePerspective(null);
    }
    for (const c of spawnedCars) {
      const i = cars.indexOf(c);
      if (i >= 0) cars.splice(i, 1);
      if (nearCar === c) nearCar = null;
    }
    spawnedCars.length = 0;
    for (const obj of spawnedProps) {
      if (obj.parent) obj.parent.remove(obj);
    }
    spawnedProps.length = 0;
    towCar = rivalCar = escortCar = goldCar = policeCar = null;
    hideBeacon();
  }

  function spawnStoryCar(x, z, a, color, style, tag) {
    const c = addCar(x, z, a, color, style, false, false);
    c.storyTag = tag;
    c.motorEnergy = 100;
    c.dmg = 0;
    spawnedCars.push(c);
    return c;
  }

  function spawnRoadblock(spot) {
    if (!sharedConeGeo) {
      sharedConeGeo = new T.CylinderGeometry(0.06, 0.45, 1.15, 8);
      sharedBandGeo = new T.CylinderGeometry(0.24, 0.31, 0.18, 8);
      sharedConeMat = new T.MeshBasicMaterial({ color: 0xff6229 });
      sharedStripeMat = new T.MeshBasicMaterial({ color: 0xf7fbff });
    }
    const baseY = max(0, groundAt(spot.x, spot.z));
    for (let i = -2; i <= 2; i++) {
      const off = i * 2.4;
      const cx = spot.x + cos(spot.a) * off;
      const cz = spot.z - sin(spot.a) * off;
      const cy = max(baseY, groundAt(cx, cz));
      const cone = new T.Mesh(sharedConeGeo, sharedConeMat);
      cone.position.set(cx, cy + 0.58, cz);
      const band = new T.Mesh(sharedBandGeo, sharedStripeMat);
      band.position.set(cx, cy + 0.62, cz);
      scene.add(cone, band);
      spawnedProps.push(cone, band);
    }
    // Cross-role persistent patrol car blocking part of the road
    const blockCar = spawnStoryCar(spot.x, spot.z, spot.a + HPI, 0xf2f5f2, 12, 'roadblock');
    blockCar.siren = true;
    return blockCar;
  }

  function applyRoleLook(roleId) {
    const role = CrimeStoryData.ROLES[roleId];
    if (!role || !player) return;
    if (!savedLook) {
      savedLook = { palette: player.palette, pants: player.pants, hair: player.hair };
    }
    player.palette = role.shirt;
    player.pants = role.pants;
    player.hair = role.hair;
  }

  function restoreRoleLook() {
    if (savedLook && player) {
      Object.assign(player, savedLook);
      savedLook = null;
    }
  }

  function putPlayerInCar(c, x, z, a) {
    if (!c) return;
    c.x = x; c.z = z; c.y = max(0, groundAt(x, z)); c.a = a;
    c.sp = 0; c.vx = 0; c.vz = 0; c.vy = 0; c.steer = 0; c.slip = 0;
    c.bot = false; c.dead = false; c.dmg = 0;
    player.x = x; player.z = z; player.y = c.y; player.a = a;
    enterRoadVehicle(c, false, true, false);
    cancelInput();
  }

  function goldTintValue(c) {
    const tints = [0xffca3a, 0xffaa22, 0xf5dc7f];
    return tints[(c?.unlocked?.goldTintIdx || 0) % tints.length];
  }

  function cycleGoldPaint() {
    const c = state();
    c.unlocked.goldTintIdx = ((c.unlocked.goldTintIdx || 0) + 1) % 3;
    const tint = goldTintValue(c);
    if (goldCar) goldCar.color = tint;
    if (vehicle) vehicle.color = tint;
    toast(['经典孤金', '琥珀熔金', '香槟淡金'][c.unlocked.goldTintIdx] + ' · 翼子板试色已切换');
    saveSoon();
    sfx('chime');
  }

  function payStage(chapter, stage, label) {
    const g = guard, u = soloUser();
    if (!g || !u || !stage.payout) return 0;
    const c = state(g);
    if (CrimeStoryData.isStagePaid(c, chapter.id, stage.id)) return 0;
    const prevTea = g.teaChips, hadTea = Object.hasOwn(g, 'teaChips');
    const prevBook = u.book.slice();
    const key = CrimeStoryData.stageKey(chapter.id, stage.id);
    const prevBatch = typeof savingBatch !== 'undefined' && savingBatch;
    if (typeof savingBatch !== 'undefined') savingBatch = true;
    try {
      if (!spendSolo(-stage.payout, '剧情 · ' + label)) return 0;
      CrimeStoryData.markStagePaid(c, chapter.id, stage.id, stage.payout);
      if (!persistCareer()) {
        delete c.paidStages[key];
        if (hadTea) g.teaChips = prevTea; else delete g.teaChips;
        u.book = prevBook;
        toast('存档写入失败，本段分账稍后重试', 3.5);
        return 0;
      }
    } finally {
      if (typeof savingBatch !== 'undefined') savingBatch = prevBatch;
    }
    const banner = $('chapterReward');
    if (banner) {
      banner.textContent = '★ 剧情到账　+' + stage.payout + ' 金币 · ' + chapter.title;
      banner.hidden = false;
      clearTimeout(rewardTimer);
      rewardTimer = setTimeout(() => { banner.hidden = true; }, 2800);
    }
    sfx('chime');
    return stage.payout;
  }

  function setupSceneForChapter(chapter, c) {
    clearSpawned();
    const L = CrimeStoryData.LANDMARKS;
    const tint = goldTintValue(c);
    if (chapter.id === 'ch01') {
      goldCar = spawnStoryCar(L.d4Stage.x, L.d4Stage.z, L.d4Stage.a, tint, 5, 'gold-lu');
      rivalCar = spawnStoryCar(L.d4Light.x + 3.2, L.d4Light.z + 6, L.d4Light.a, 0xffd24d, 5, 'gold-qiao');
      policeCar = spawnStoryCar(L.bridgeLock.x - 2, L.bridgeLock.z, HPI, 0xf2f5f2, 12, 'police');
      policeCar.siren = true;
      towCar = spawnStoryCar(L.towIntercept.x, L.towIntercept.z, -1.6, 0x607a50, 10, 'tow');
      putPlayerInCar(goldCar, L.d4Stage.x, L.d4Stage.z, L.d4Stage.a);
      flashCurtain('第一章 · 全城就这一辆', '陆响 · 周一毕业车展');
    } else if (chapter.id === 'ch03') {
      policeCar = spawnStoryCar(L.policeStart.x, L.policeStart.z, L.policeStart.a, 0xf2f5f2, 12, 'shao-patrol');
      policeCar.siren = true;
      rivalCar = spawnStoryCar(L.fakeAppraiser.x, L.fakeAppraiser.z, L.fakeAppraiser.a, 0xd6dfdf, 7, 'fake-appraiser');
      goldCar = spawnStoryCar(L.luBreachStart.x, L.luBreachStart.z, L.luBreachStart.a, tint, 5, 'gold-lu');
      putPlayerInCar(policeCar, L.policeStart.x, L.policeStart.z, L.policeStart.a);
      flashCurtain('第三章 · 模范警察', '邵正 · 封锁待会儿轮到自己闯');
    } else if (chapter.id === 'ch08') {
      const dev = c.choices.ch5_budget === 'lift' ? 'VIP专梯' : '重型吊车';
      const ally = c.choices.ch7_ally === 'lindi' ? '林笛' : '罗隼';
      goldCar = spawnStoryCar(L.galaStage.x, L.galaStage.z, L.galaStage.a, tint, 5, 'heist-van');
      policeCar = spawnStoryCar(L.galaCorridor.x, L.galaCorridor.z, L.galaCorridor.a, 0xf2f5f2, 12, 'shao-patrol');
      policeCar.siren = true;
      escortCar = spawnStoryCar(L.riverAmbush.x, L.riverAmbush.z, L.riverAmbush.a, 0x7d1e3f, 6, 'qiao-car');
      putPlayerInCar(escortCar, L.galaStage.x, L.galaStage.z, L.galaStage.a);
      flashCurtain('第八章 · 请抢本行', '设备：' + dev + ' · 接应：' + ally);
    } else {
      const firstSpot = CrimeStoryData.resolveStageSpot(chapter.id, chapter.stages[0], c);
      const role = CrimeStoryData.ROLES[chapter.role];
      const style = chapter.role === 'shao' ? 12 : chapter.role === 'liang' ? 10 : chapter.role === 'qiao' ? 6 : 5;
      const color = chapter.role === 'shao' ? 0xf2f5f2 : chapter.role === 'liang' ? 0x607a50 : chapter.role === 'qiao' ? 0x7d1e3f : tint;
      goldCar = spawnStoryCar(firstSpot.x - 4, firstSpot.z - 4, firstSpot.a, color, style, 'chapter-car');
      putPlayerInCar(goldCar, firstSpot.x - 4, firstSpot.z - 4, firstSpot.a);
      flashCurtain('第 ' + String(chapter.num).padStart(2, '0') + ' 章 · ' + chapter.title, (role?.name || '') + ' · ' + chapter.day);
    }
  }

  function startChapter(chapterId) {
    const g = guard, u = soloUser();
    if (!g || !u || me || inArena || g.zombie) return false;
    if (playing(g) || g.phase === 'loot' || u.workTarget || race) {
      toast('请先结束当前挑战、赛事或订单再进入剧情');
      return false;
    }
    const chapter = CrimeStoryData.chapterById(chapterId);
    if (!chapter) return false;
    const c = state(g);
    c.activeChapter = chapter.id;
    c.stageIndex = 0;
    c.role = chapter.role;
    run = {
      chapter,
      stageIdx: 0,
      role: chapter.role,
      finished: false,
      endedKey: '',
      bridgeRoadblock: null,
      allyUsed: false,
      prevPos: { x: player.x, y: player.y, z: player.z, a: player.a }
    };
    skillBoost = 0;
    skillCD = 0;
    subStamp = '';
    hudStamp = '';
    subBottom = -1;
    resumeGame();
    ensureUI();
    applyRoleLook(chapter.role);
    setupSceneForChapter(chapter, c);
    hudEl.hidden = false;
    subEl.hidden = false;
    updateQuick(soloUser());
    updateStageMarker();
    renderHUD();
    renderSub();
    placeSub();
    saveSoon();
    return true;
  }

  function currentStage() {
    if (!run || run.finished) return null;
    return run.chapter.stages[run.stageIdx] || null;
  }

  function switchRoleTo(roleId, car, spot, hint) {
    if (!run || !roleId) return;
    run.role = roleId;
    state().role = roleId;
    applyRoleLook(roleId);
    if (car && spot) putPlayerInCar(car, spot.x, spot.z, spot.a);
    const r = CrimeStoryData.ROLES[roleId];
    flashCurtain('切换视角 · ' + (r?.name || ''), hint || (r?.ability ? '专长：' + r.ability : ''));
  }

  function updateStageMarker() {
    const st = currentStage();
    if (!st) { hideBeacon(); return; }
    const spot = CrimeStoryData.resolveStageSpot(run.chapter.id, st, state());
    const r = CrimeStoryData.ROLES[st.role || run.role];
    const hex = parseInt((r?.color || '#ffca3a').slice(1), 16);
    placeBeacon(spot.x, spot.z, hex);
    if (typeof MapLanding !== 'undefined' && MapLanding.mark) {
      const m = MapLanding.mark(spot.x, spot.z);
      if (m?.d) {
        m.d.name = m.d.short = st.label;
        if (typeof pin !== 'undefined') pin = m.d.id;
        if (typeof RouteLine !== 'undefined') RouteLine.reset?.();
      }
    }
  }

  function advanceStage(choiceVal = '') {
    if (!run) return;
    const g = guard, c = state(g);
    const ch = run.chapter, st = currentStage();
    if (!st) return;

    if (st.choiceKey && choiceVal) {
      CrimeStoryData.setChoice(c, st.choiceKey, choiceVal);
      // Real-world consequences inside Ch03!
      if (ch.id === 'ch03' && st.id === 'deploy') {
        const blockSpot = choiceVal === 'garage' ? CrimeStoryData.LANDMARKS.policeGarage : CrimeStoryData.LANDMARKS.policeBridge;
        run.bridgeRoadblock = spawnRoadblock(blockSpot);
        toast('已实装巡逻车封锁：' + (choiceVal === 'garage' ? '车库坡道' : '大桥北口'), 3);
      }
      if (ch.id === 'ch16' && st.mode === 'ending') {
        CrimeStoryData.setChoice(c, 'ch16_ending', choiceVal);
        c.ending = choiceVal;
      }
    }

    payStage(ch, st, st.label);

    // Trigger mid-chapter character switch & scene handoff beats
    if (ch.id === 'ch01' && st.id === 'bridge') {
      c.unlocked.goldPaint = true;
      toast('解锁专属金漆试样！可随时点击「试金漆」切换颜色', 3);
    }
    if (ch.id === 'ch01' && st.id === 'chaseTow' && goldCar) {
      // Simulate reclaiming the player's gold car at the unload yard
      putPlayerInCar(goldCar, CrimeStoryData.LANDMARKS.unloadYard.x - 16, CrimeStoryData.LANDMARKS.unloadYard.z + 10, 0.4);
    }
    if (ch.id === 'ch01' && st.id === 'lift') {
      c.unlocked.washPit = true;
      c.unlocked.goldPaint = true;
    }

    run.stageIdx++;
    c.stageIndex = run.stageIdx;

    if (run.stageIdx >= ch.stages.length) {
      run.finished = true;
      if (!c.clearedChapters.includes(ch.id)) c.clearedChapters.push(ch.id);
      if (ch.id === 'ch03') c.unlocked.policeArena = true;
      if (ch.id === 'ch04') c.unlocked.sharedGarage = true;
      if (ch.id === 'ch08') c.unlocked.heistMod = true;
      hideBeacon();
      saveSoon();
      subStamp = '';
      hudStamp = '';
      renderHUD();
      renderSub();
      return;
    }

    const nextSt = ch.stages[run.stageIdx];
    const nextRole = nextSt.role || ch.role;

    // Cross-character handoffs keeping previous world edits intact!
    if (ch.id === 'ch03' && nextSt.id === 'breach') {
      switchRoleTo('lu', goldCar, CrimeStoryData.LANDMARKS.luBreachStart, '闯入你刚才在邵正视角设下的封锁！');
    } else if (ch.id === 'ch03' && nextSt.id === 'returnShao') {
      if (goldCar) c.parkedCar = { x: round(goldCar.x), z: round(goldCar.z), a: +goldCar.a.toFixed(2) };
      switchRoleTo('shao', policeCar, { x: CrimeStoryData.LANDMARKS.loadingDock.x - 18, z: CrimeStoryData.LANDMARKS.loadingDock.z + 12, a: 1.58 }, '陆响刚才停下的金车挡住了退路！');
    } else if (ch.id === 'ch08' && nextSt.id === 'evac') {
      switchRoleTo('shao', policeCar, CrimeStoryData.LANDMARKS.galaCorridor, '决定先开员工门还是起步车道');
    } else if (ch.id === 'ch08' && nextSt.id === 'escape') {
      const startSpot = c.choices.ch5_budget === 'lift' ? CrimeStoryData.LANDMARKS.galaCorridor : { x: CrimeStoryData.LANDMARKS.galaStage.x + 20, z: CrimeStoryData.LANDMARKS.galaStage.z + 12, a: 1.65 };
      const devLabel = c.choices.ch5_budget === 'lift' ? 'VIP专梯地库路线' : '重型吊车飞跃路线';
      switchRoleTo('lu', goldCar, startSpot, devLabel + ' · ' + (c.choices.ch7_ally === 'lindi' ? '林笛开侧门' : '罗隼备扶正'));
    } else if (ch.id === 'ch08' && nextSt.id === 'cover') {
      switchRoleTo('qiao', escortCar, { x: CrimeStoryData.LANDMARKS.riverAmbush.x - 14, z: CrimeStoryData.LANDMARKS.riverAmbush.z - 8, a: -1.4 }, '河岸接应掩护运钞展车');
    } else if (ch.id === 'ch08' && nextSt.id === 'split') {
      switchRoleTo('lu', goldCar, { x: CrimeStoryData.LANDMARKS.hallLift.x + 12, z: CrimeStoryData.LANDMARKS.hallLift.z + 6, a: -0.9 }, '冲上舞厅升降台当场分钱！');
    } else if (nextRole !== run.role) {
      const targetSpot = CrimeStoryData.resolveStageSpot(ch.id, nextSt, c);
      switchRoleTo(nextRole, goldCar || policeCar || escortCar, { x: targetSpot.x - 10, z: targetSpot.z - 8, a: targetSpot.a });
    }

    updateStageMarker();
    subStamp = '';
    hudStamp = '';
    renderHUD();
    renderSub();
    saveSoon();
  }

  function completeActionStage() {
    const st = currentStage();
    if (!st || (st.mode !== 'action')) return;
    if (run.chapter.id === 'ch01' && st.id === 'ignite' && goldCar) {
      goldCar.sp = 10;
      sfx('engine');
    }
    if (run.chapter.id === 'ch03' && st.id === 'siren' && policeCar) {
      policeCar.siren = true;
      sfx('horn');
    }
    advanceStage('');
  }

  function chooseOption(val) {
    const st = currentStage();
    if (!st || (st.mode !== 'choice' && st.mode !== 'ending')) return;
    advanceStage(val);
  }

  function triggerAbility() {
    if (!run || skillCD > 0) return;
    const roleId = run.role;
    const role = CrimeStoryData.ROLES[roleId];
    skillCD = 6;
    if (roleId === 'lu' || roleId === 'su') {
      skillBoost = 3.5;
      if (vehicle) { vehicle.slip = 0; vehicle.sp = max(vehicle.sp, 18); }
      toast(role.name + ' · ' + role.ability + '激活！转向稳定 3.5s');
      sfx('chime');
    } else if (roleId === 'qiao') {
      const p = vehicle || player;
      if (!escortCar) escortCar = spawnStoryCar(p.x + 5, p.z + 5, p.a, 0x607a50, 10, 'abao-escort');
      else { escortCar.x = p.x + 5; escortCar.z = p.z + 5; escortCar.a = p.a; }
      toast('阿保已开拖车赶到身侧掩护！');
      sfx('horn');
    } else if (roleId === 'shao') {
      const spot = CrimeStoryData.resolveStageSpot(run.chapter.id, currentStage() || run.chapter.stages[0], state());
      if (!run.bridgeRoadblock) run.bridgeRoadblock = spawnRoadblock({ x: spot.x, z: spot.z, a: spot.a });
      toast('邵正已调动巡逻车封控前方路口！');
      sfx('horn');
    } else if (roleId === 'liang') {
      if (vehicle) vehicle.sp = max(vehicle.sp, 22);
      toast('梁万钧动用公司预算：全线绿灯通行！');
      sfx('chime');
    }
    hudStamp = '';
    renderHUD();
  }

  function exit(showToast = false) {
    const prevPos = run?.prevPos;
    clearSpawned();
    restoreRoleLook();
    if (prevPos && player && !vehicle) {
      Object.assign(player, { x: prevPos.x, y: prevPos.y, z: prevPos.z, a: prevPos.a });
    }
    run = null;
    skillBoost = 0;
    skillCD = 0;
    subStamp = '';
    hudStamp = '';
    subBottom = -1;
    if (hudEl) hudEl.hidden = true;
    if (subEl) subEl.hidden = true;
    if (typeof pin !== 'undefined') pin = -1;
    if (typeof RouteLine !== 'undefined') RouteLine.reset?.();
    updateQuick(soloUser());
    if (showToast) toast('已返回自由街区，剧情进度与已到账金币已保留');
    saveSoon();
  }

  function cleanup() {
    clearSpawned();
    restoreRoleLook();
    run = null;
    skillBoost = 0;
    skillCD = 0;
    clearTimeout(curtainTimer);
    if (hudEl) hudEl.hidden = true;
    if (subEl) subEl.hidden = true;
    if (curtainEl) curtainEl.hidden = true;
  }

  function renderHUD() {
    if (!hudEl || !run) return;
    const role = CrimeStoryData.ROLES[run.role] || CrimeStoryData.ROLES.lu;
    const st = currentStage();
    const pos = vehicle || player;
    const dist = st ? round(hypot(pos.x - CrimeStoryData.resolveStageSpot(run.chapter.id, st, state()).x, pos.z - CrimeStoryData.resolveStageSpot(run.chapter.id, st, state()).z)) : 0;
    const cdText = skillCD > 0 ? ceil(skillCD) + 's' : role.ability;
    const stamp = run.chapter.id + ':' + run.stageIdx + ':' + run.role + ':' + floor(dist / 5) + ':' + ceil(skillCD) + ':' + Number(run.finished);
    if (stamp === hudStamp) return;
    hudStamp = stamp;
    hudEl.style.setProperty('--cr-role', role.color);
    hudEl.innerHTML =
      '<span class="crRole">' + role.name + '</span>' +
      '<div class="crInfo"><b>' + (run.finished ? '✓ ' + run.chapter.title + ' 已完成' : st.label) + '</b>' +
      '<small>第 ' + run.chapter.num + '/16 章 · ' + run.chapter.day + (run.finished ? '' : ' · ' + dist + 'm') + '</small></div>' +
      '<button class="crSkill" data-cr="skill" ' + (skillCD > 0 ? 'disabled' : '') + '>' + cdText + '</button>' +
      '<button data-cr="board">章节</button>' +
      '<button class="crExit" data-cr="exit">退出</button>';
  }

  function renderSub() {
    if (!subEl || !run) return;
    const c = state(), ch = run.chapter, st = currentStage();
    const stamp = ch.id + ':' + run.stageIdx + ':' + Number(run.finished) + ':' + JSON.stringify(c.choices) + ':' + (c.unlocked.goldTintIdx || 0);
    if (stamp === subStamp) return;
    subStamp = stamp;

    if (run.finished) {
      const nextCh = CrimeStoryData.CHAPTERS[ch.num] || null;
      const endInfo = ch.id === 'ch16' && c.ending ? CrimeStoryData.ENDINGS[c.ending] : null;
      const prog = CrimeStoryData.chapterProgress(c, ch.id);
      subEl.style.setProperty('--cr-role', '#ffca3a');
      subEl.innerHTML =
        '<div class="crLine"><strong>' + (endInfo ? '结局 · ' + endInfo.title : '本章完成') + '</strong><span>' + esc(endInfo ? endInfo.summary : ch.twist) + '</span></div>' +
        '<div class="crHint">本章累计到账 +' + prog.earned + ' / ' + prog.total + ' 金币 · ' + esc(endInfo ? endInfo.perk : ch.rewardNote) + '</div>' +
        '<div class="crActions">' +
          (nextCh ? '<button class="crPrimary" data-cr="next" data-next="' + nextCh.id + '">继续第 ' + String(nextCh.num).padStart(2, '0') + ' 章 · ' + nextCh.title + '</button>' : '') +
          '<button data-cr="finish">返回自由街区</button>' +
        '</div>';
      return;
    }

    const r = CrimeStoryData.ROLES[st.role || run.role] || CrimeStoryData.ROLES.lu;
    subEl.style.setProperty('--cr-role', r.color);
    let actions = '';
    if (st.mode === 'action') {
      actions = '<div class="crActions"><button class="crPrimary" data-cr="act">' + esc(st.actionText || '执行') + '</button></div>';
    } else if (st.mode === 'choice' || st.mode === 'ending') {
      actions = '<div class="crActions">' + st.options.map(o =>
        '<button data-cr="choice" data-choice="' + o.value + '">' + esc(o.label) + '<small>' + esc(o.desc || '') + '</small></button>'
      ).join('') + '</div>';
    } else if (ch.id === 'ch01' && run.stageIdx >= 4) {
      actions = '<div class="crActions"><button data-cr="paint">试金漆（切换翼子板颜色）</button></div>';
    }
    subEl.innerHTML =
      '<div class="crLine"><strong>' + esc(st.speaker || r.name) + '</strong><span>' + esc(st.line || st.label) + '</span></div>' +
      (st.sub ? '<div class="crHint">' + esc(st.sub) + '</div>' : '') +
      actions;
  }

  function tick(dt) {
    if (!run || !guard || me || inArena || guard.zombie) {
      if (hudEl && !hudEl.hidden) hudEl.hidden = true;
      if (subEl && !subEl.hidden) subEl.hidden = true;
      return;
    }
    if (gate || paused || director || viewer) {
      hudEl.hidden = true;
      subEl.hidden = true;
      return;
    }
    hudEl.hidden = false;
    subEl.hidden = false;

    if (skillCD > 0) skillCD = max(0, skillCD - dt);
    if (skillBoost > 0) {
      skillBoost = max(0, skillBoost - dt);
      if (vehicle && !vehicle.dead) {
        vehicle.slip *= 0.4;
      }
    }

    // Pulse beacon smoothly without allocations
    if (beaconRing?.visible && beaconBeam?.visible) {
      beaconRing.rotation.y += dt * 1.1;
      beaconBeam.rotation.y -= dt * 0.7;
      const pulse = 1 + sin(sim * 4) * 0.08;
      beaconRing.scale.set(pulse, 1, pulse);
    }

    const st = currentStage();
    if (st && st.mode === 'drive') {
      const spot = CrimeStoryData.resolveStageSpot(run.chapter.id, st, state());
      const pos = vehicle || player;
      const dist = hypot(pos.x - spot.x, pos.z - spot.z);
      if (dist <= (st.radius || 24)) {
        advanceStage('');
      }
    }

    // Subtle convoy animation for rival gold car in ch01
    if (rivalCar && run.chapter.id === 'ch01' && run.stageIdx <= 3) {
      const wave = sin(sim * 0.8) * 1.5;
      rivalCar.x = CrimeStoryData.LANDMARKS.d4Light.x + 3.2 + wave;
    }

    renderHUD();
    renderSub();
    placeSub();
  }

  function openBoard(index) {
    const g = guard, u = soloUser();
    if (!u || me || inArena || g.zombie) return storyMenu();
    const c = state(g);
    const defaultCh = run?.chapter || CrimeStoryData.nextUnfinishedChapter(c);
    const at = clamp(index ?? (defaultCh.num - 1), 0, CrimeStoryData.CHAPTERS.length - 1);
    const ch = CrimeStoryData.CHAPTERS[at];
    const actIdx = ch.act - 1;
    const act = CrimeStoryData.ACTS[actIdx];
    const cons = CrimeStoryData.resolveConsequences(c);
    const prog = CrimeStoryData.chapterProgress(c, ch.id);
    const totalEarned = CrimeStoryData.totalPaid(c);

    const tabs = CrimeStoryData.ACTS.map((a, j) => {
      const list = CrimeStoryData.CHAPTERS.slice(a.range[0], a.range[1] + 1);
      const cleared = list.filter(x => c.clearedChapters.includes(x.id)).length;
      return '<button data-act="' + a.range[0] + '" class="' + (actIdx === j ? 'chosen' : '') + '">第 ' + a.id + ' 幕 · ' + a.title + '　' + cleared + '/' + list.length + '<small>' + a.day + ' · ' + a.budget.toLocaleString() + ' 金币</small></button>';
    }).join('');

    const rows = CrimeStoryData.CHAPTERS.slice(act.range[0], act.range[1] + 1).map(item => {
      const p = CrimeStoryData.chapterProgress(c, item.id);
      const badge = item.playable === 'full' ? '<span class="crTag full">深度3D</span>' : '<span class="crTag">可玩</span>';
      const icon = p.cleared ? '✓ ' : (run?.chapter.id === item.id ? '⚑ ' : '◇ ');
      const stLabel = p.cleared ? '已通关（可重玩）' : (p.earned > 0 ? '已领 ' + p.earned + '/' + p.total : CrimeStoryData.ROLES[item.role]?.name + ' · ' + item.day);
      return '<button class="' + (item.id === ch.id ? 'chosen' : '') + '" data-crch="' + (item.num - 1) + '"><strong>' + icon + String(item.num).padStart(2, '0') + ' ' + item.title + badge + '</strong><b>＋' + item.budget + '</b><small>' + stLabel + '</small></button>';
    }).join('');

    const ch8Setup = ch.id === 'ch08' ? (
      '<div class="crMeta"><b>第八章 2×2 组合体验</b>（可切换测试不同路线与救场）' +
      '<div class="crSetup">' +
        '<button data-set="ch5_budget:crane" class="' + (cons.ch8Device === 'crane' ? 'picked' : '') + '">吊车路线</button>' +
        '<button data-set="ch5_budget:lift" class="' + (cons.ch8Device === 'lift' ? 'picked' : '') + '">专梯路线</button>' +
        '<button data-set="ch7_ally:luosun" class="' + (cons.ch8Ally === 'luosun' ? 'picked' : '') + '">罗隼接应</button>' +
        '<button data-set="ch7_ally:lindi" class="' + (cons.ch8Ally === 'lindi' ? 'picked' : '') + '">林笛接应</button>' +
      '</div></div>'
    ) : '';

    const consBox =
      '<div class="crMeta"><b>跨章因果（已生效）</b><br>' +
      '01 发布会：' + esc(cons.pressRoute) + ' · 03 封锁：' + esc(cons.ch3RoadblockLabel) + '<br>' +
      '08 设备：' + esc(cons.ch8DeviceLabel) + ' · 接应：' + esc(cons.ch8AllyLabel) +
      (cons.ending ? '<br>结局：<b>' + esc(cons.ending.title) + '</b>' : '') + '</div>';

    openSheet('pause',
      '<section class="storyBoard">' + growthHeader('crime', u, g) +
      '<nav>' + tabs + '</nav>' +
      '<main>' + rows + '</main>' +
      '<aside>' +
        '<strong>第 ' + String(ch.num).padStart(2, '0') + ' 章 · ' + ch.title + '</strong>' +
        '<small>视角：' + ch.roles.map(k => CrimeStoryData.ROLES[k]?.name).join(' / ') + ' · ' + ch.day + ' · 首通 ' + totalEarned.toLocaleString() + '/' + CrimeStoryData.TOTAL_BUDGET.toLocaleString() + '</small>' +
        '<p>' + esc(ch.hook) + '</p>' +
        '<div class="crTwist">' + esc(ch.twist) + '</div>' +
        ch8Setup +
        consBox +
        '<b>章节预算　＋' + ch.budget + ' 金币</b>' +
        '<small>' + esc(ch.rewardNote) + (prog.cleared ? ' · 已首通，重玩不重复发奖' : '') + '</small>' +
        '<button class="gold" data-play="' + ch.id + '">' + (run?.chapter.id === ch.id ? '重新开始本章' : prog.cleared ? '重玩本章（体验分支）' : '立即开始本章') + '</button>' +
      '</aside></section>'
    );
    $('sheet').classList.add('storyOpen');
    const root = $('sheet').querySelector('.storyBoard');
    root.onclick = e => {
      const b = e.target.closest('button');
      if (!b) return;
      if (handleGrowthNav(b)) return;
      if (b.dataset.act !== undefined) return openBoard(+b.dataset.act);
      if (b.dataset.crch !== undefined) return openBoard(+b.dataset.crch);
      if (b.dataset.set) {
        const [k, v] = b.dataset.set.split(':');
        CrimeStoryData.setChoice(c, k, v);
        saveSoon();
        return openBoard(at);
      }
      if (b.dataset.play) startChapter(b.dataset.play);
    };
  }

  return {
    active,
    state,
    openBoard,
    startChapter,
    triggerAbility,
    tick,
    exit,
    cleanup
  };
})();
