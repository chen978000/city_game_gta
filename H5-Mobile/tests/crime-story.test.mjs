import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const root = path.resolve(import.meta.dirname, '..');
const CrimeStoryData = require(path.join(root, 'src/online/crime-story-data.js'));

test('campaign has 4 acts, 16 chapters, and exact 26,400 coin budget matching docs/story-missions.md', () => {
  assert.equal(CrimeStoryData.ACTS.length, 4);
  assert.equal(CrimeStoryData.CHAPTERS.length, 16);
  assert.equal(CrimeStoryData.TOTAL_BUDGET, 26400);
  assert.equal(CrimeStoryData.totalPlannedBudget(), 26400);

  const actBudgets = CrimeStoryData.ACTS.map(act => {
    const chs = CrimeStoryData.CHAPTERS.slice(act.range[0], act.range[1] + 1);
    const sum = chs.reduce((s, ch) => s + ch.budget, 0);
    assert.equal(sum, act.budget, `Act ${act.id} budget mismatch`);
    return sum;
  });
  assert.deepEqual(actBudgets, [3600, 5800, 7400, 9600]);

  for (const ch of CrimeStoryData.CHAPTERS) {
    const stageSum = ch.stages.reduce((s, st) => s + (st.payout || 0), 0);
    assert.equal(stageSum, ch.budget, `${ch.id} stage payouts (${stageSum}) must equal chapter budget (${ch.budget})`);
    assert.ok(ch.stages.length >= 4, `${ch.id} must have >= 4 playable stages`);
  }

  // Verify exact staged payouts for the three full 3D showcase chapters
  const ch1 = CrimeStoryData.chapterById('ch01');
  const ch3 = CrimeStoryData.chapterById('ch03');
  const ch8 = CrimeStoryData.chapterById('ch08');
  assert.equal(ch1.playable, 'full');
  assert.equal(ch3.playable, 'full');
  assert.equal(ch8.playable, 'full');
  assert.deepEqual(ch1.stages.map(s => s.payout), [100, 0, 100, 0, 150, 0, 150, 0, 100]);
  assert.deepEqual(ch3.stages.map(s => s.payout), [80, 0, 160, 240, 320]);
  assert.deepEqual(ch8.stages.map(s => s.payout), [300, 400, 500, 500, 800]);
});

test('markStagePaid is idempotent and ensureCampaign preserves city and siege ledgers', () => {
  const g = {
    mainLedger: {
      city: { i: 12, n: 1, bought: true },
      siege: { i: 2, n: 4, bought: false }
    }
  };
  const c = CrimeStoryData.ensureCampaign(g);
  assert.deepEqual(g.mainLedger.city, { i: 12, n: 1, bought: true });
  assert.deepEqual(g.mainLedger.siege, { i: 2, n: 4, bought: false });

  assert.equal(CrimeStoryData.markStagePaid(c, 'ch01', 'ignite', 100), 100);
  assert.equal(CrimeStoryData.markStagePaid(c, 'ch01', 'ignite', 100), 0);
  assert.equal(CrimeStoryData.isStagePaid(c, 'ch01', 'ignite'), true);
  assert.equal(CrimeStoryData.markStagePaid(c, 'ch01', 'light', 100), 100);
  assert.equal(CrimeStoryData.totalPaid(c), 200);

  const prog = CrimeStoryData.chapterProgress(c, 'ch01');
  assert.equal(prog.earned, 200);
  assert.equal(prog.total, 600);
  assert.equal(prog.cleared, false);

  // Full clear sums cleanly to 26,400 even if replayed twice
  for (const ch of CrimeStoryData.CHAPTERS) {
    for (const st of ch.stages) {
      if (st.payout > 0) CrimeStoryData.markStagePaid(c, ch.id, st.id, st.payout);
    }
    if (!c.clearedChapters.includes(ch.id)) c.clearedChapters.push(ch.id);
  }
  assert.equal(CrimeStoryData.totalPaid(c), 26400);
  // Replay yields 0
  assert.equal(CrimeStoryData.markStagePaid(c, 'ch08', 'split', 800), 0);
  assert.equal(CrimeStoryData.totalPaid(c), 26400);
});

test('branching choices drive consequences, Ch08 2x2 dynamic route spots, and all 3 endings', () => {
  const c = CrimeStoryData.createEmptyCampaign();
  const ch8 = CrimeStoryData.chapterById('ch08');
  const ch8Escape = ch8.stages.find(s => s.id === 'escape');

  // Default crane + luosun
  let cons = CrimeStoryData.resolveConsequences(c);
  assert.equal(cons.ch8Device, 'crane');
  assert.equal(cons.ch8Ally, 'luosun');
  assert.equal(CrimeStoryData.resolveStageSpot('ch08', ch8Escape, c), CrimeStoryData.LANDMARKS.heistCraneExit);

  // Switch to lift + lindi + Ch03 garage roadblock + Ch01 choices
  CrimeStoryData.setChoice(c, 'ch1_press', 'solo');
  CrimeStoryData.setChoice(c, 'ch1_alley', 'shop');
  CrimeStoryData.setChoice(c, 'ch3_block', 'garage');
  CrimeStoryData.setChoice(c, 'ch5_budget', 'lift');
  CrimeStoryData.setChoice(c, 'ch7_ally', 'lindi');
  CrimeStoryData.setChoice(c, 'ch8_door', 'lane');
  CrimeStoryData.setChoice(c, 'ch10_share', 'keep');
  CrimeStoryData.setChoice(c, 'ch11_sign', 'coauthor');
  CrimeStoryData.setChoice(c, 'ch12_page', 'confess');
  CrimeStoryData.setChoice(c, 'ch15_media', 'edit');

  cons = CrimeStoryData.resolveConsequences(c);
  assert.match(cons.pressRoute, /马小满/);
  assert.match(cons.ch2Entry, /舞厅后门/);
  assert.equal(cons.ch3Roadblock, 'garage');
  assert.equal(cons.ch8Device, 'lift');
  assert.equal(cons.ch8Ally, 'lindi');
  assert.equal(cons.ch11Coauthor, true);
  assert.equal(cons.ch12Clean, true);
  assert.match(cons.ch15Channel, /鲍一帆/);
  assert.equal(CrimeStoryData.resolveStageSpot('ch08', ch8Escape, c), CrimeStoryData.LANDMARKS.heistLiftExit);

  // All 3 Ch16 endings map to distinct landmark locations
  const ch16End = CrimeStoryData.chapterById('ch16').stages.find(s => s.mode === 'ending');
  const endSpots = new Set();
  for (const key of ['coop', 'landlord', 'broadcast']) {
    CrimeStoryData.setChoice(c, 'ch16_ending', key);
    const resolved = CrimeStoryData.resolveConsequences(c);
    assert.equal(resolved.ending?.id, key);
    const spot = CrimeStoryData.resolveStageSpot('ch16', ch16End, c);
    endSpots.add(`${spot.x},${spot.z}`);
  }
  assert.equal(endSpots.size, 3);
});

test('H5-Mobile wiring drops only the crime story plot, keeps the main task system and wires the city police', () => {
  const onlineSrc = fs.readFileSync(path.join(root, 'src/online.js'), 'utf8');
  assert.doesNotMatch(onlineSrc, /@include online\/crime-story/);
  assert.doesNotMatch(onlineSrc, /\bCrimeStory\b/);
  assert.match(onlineSrc, /@include online\/story\.js/);
  assert.match(onlineSrc, /storyMenu,storyEvent/);

  const soloSrc = fs.readFileSync(path.join(root, 'src/online/solo.js'), 'utf8');
  assert.doesNotMatch(soloSrc, /CrimeStory\.tick/);
  assert.match(soloSrc, /Police\.tick\(dt\)/);

  const careerSrc = fs.readFileSync(path.join(root, 'src/online/career.js'), 'utf8');
  assert.match(careerSrc, /Police\.snapshot\(\)/);

  const dailySrc = fs.readFileSync(path.join(root, 'src/online/daily.js'), 'utf8');
  assert.doesNotMatch(dailySrc, /data-tab="crime"/);
  assert.doesNotMatch(dailySrc, /CrimeStory/);
  assert.match(dailySrc, /data-tab="story"[^>]*>街区成长/);
  assert.match(dailySrc, /data-tab="live"[^>]*>进行中/);
  assert.match(dailySrc, /if\(tab==='story'\)storyMenu\(\);/);

  const storySrc = fs.readFileSync(path.join(root, 'src/online/story.js'), 'utf8');
  assert.match(storySrc, /function storyEvent\(kind,qty=1,dedupeKey=''\)\{\n const g=guard;/);
  assert.match(storySrc, /function goChapter\(type\)\{/);
  assert.match(storySrc, /function storyMenu\(index,filter=false\)\{/);
  assert.match(storySrc, /typeof CrimeStory!=='undefined'&&CrimeStory\.active\(\)/);

  const marketSrc = fs.readFileSync(path.join(root, 'src/online/market.js'), 'utf8');
  assert.doesNotMatch(marketSrc, /\bCrimeStory\b/);
  assert.doesNotMatch(marketSrc, /data-fast="crime"/);
  assert.doesNotMatch(marketSrc, /dismissCrime/);
  assert.match(marketSrc, /<b>\$<\/b>/);
  assert.match(marketSrc, /\['task','任务'/);
  assert.match(marketSrc, /data-fast="track"/);
  assert.match(marketSrc, /if\(id==='task'\)storyMenu\(\);/);
  assert.match(marketSrc, /if\('earn'in d\)return storyMenu\(\);/);

  assert.match(fs.readFileSync(path.join(root, 'src/ui/pause-menu.js'), 'utf8'), /data-go="story"/);
  assert.match(fs.readFileSync(path.join(root, 'src/zombie.js'), 'utf8'), /data-go="story"/);
  assert.match(fs.readFileSync(path.join(root, 'src/screens.js'), 'utf8'), /action==='story'\).*Online\.storyMenu\(\)/);
  assert.match(fs.readFileSync(path.join(root, 'src/online/chests.js'), 'utf8'), /return storyMenu\(\);/);

  const orderSrc = fs.readFileSync(path.join(root, 'src/order.txt'), 'utf8');
  assert.match(orderSrc, /^police$/m);
  const policeSrc = fs.readFileSync(path.join(root, 'src/police.js'), 'utf8');
  assert.match(policeSrc, /const Police=/);

  const runtimeSrc = fs.readFileSync(path.join(root, 'src/online/crime-story.js'), 'utf8');
  const threeBundle = fs.readFileSync(path.join(root, 'vendor/three.min.js'), 'utf8');
  const exportBlock = threeBundle.slice(threeBundle.indexOf('Kc(cm,{'), threeBundle.indexOf('});var ', threeBundle.indexOf('Kc(cm,{')));
  const exportedNames = new Set([...exportBlock.matchAll(/([A-Za-z0-9_]+):\(\)=>/g)].map(m => m[1]));
  const usedNames = new Set([...runtimeSrc.matchAll(/\bT\.([A-Za-z0-9_]+)/g)].map(m => m[1]));
  for (const name of usedNames) {
    assert.ok(exportedNames.has(name), `T.${name} is not exported by H5-Mobile/vendor/three.min.js`);
  }
});
