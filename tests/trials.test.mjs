// 체험단 모음 (2026-12-17): 데이터 규칙, 바로가기 링크, 하단 메뉴
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { SEED_TRIALS, isSafeLink, isTrialOpen, trialIdFromLink, sortTrials } from '../web/src/features/trials/data.js';

const read = p => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

test('the first 9 items are bundled with ids taken from their Threads posts', () => {
  assert.equal(SEED_TRIALS.length, 9);
  const ids = new Set(SEED_TRIALS.map(t => t.id));
  assert.equal(ids.size, 9);
  for(const t of SEED_TRIALS){
    assert.match(t.id, /^th_[A-Za-z0-9_-]+$/);
    assert.ok(isSafeLink(t.link));
    assert.ok(t.category && t.name && t.summary);
  }
  assert.equal(trialIdFromLink('https://www.threads.com/@areve_snap/post/Dg9R-ujj-dU'), 'th_Dg9R-ujj-dU');
  assert.equal(trialIdFromLink('https://example.com/x'), null);
});

test('open / past: deadline decides, otherwise 30 days after collection', () => {
  const today = '2026-12-17';
  assert.equal(isTrialOpen({ deadline: '2026-12-17' }, today), true);
  assert.equal(isTrialOpen({ deadline: '2026-12-16' }, today), false);
  assert.equal(isTrialOpen({ collectedAt: '2026-11-18' }, today), true);
  assert.equal(isTrialOpen({ collectedAt: '2026-11-16' }, today), false);
  assert.equal(isTrialOpen({}, today), true);
  assert.deepEqual(sortTrials([{ id: 'a', collectedAt: '2026-12-01' }, { id: 'b', collectedAt: '2026-12-10' }]).map(x => x.id), ['b', 'a']);
});

test('only https links are opened', () => {
  assert.equal(isSafeLink('https://www.threads.com/@x/post/1'), true);
  assert.equal(isSafeLink('javascript:alert(1)'), false);
  assert.equal(isSafeLink('http://x.com'), false);
  assert.equal(isSafeLink('https://x.com/a b'), false);
});

test('체험단 has its own page, bottom-menu button and direct links', () => {
  const html = read('web/index.html');
  const main = read('web/src/main.js');
  assert.match(html, /<section class="page" id="page-trials">/);
  assert.match(html, /<button class="nav-btn" data-page="trials" onclick="go\('trials'\)">[\s\S]*?<span class="lb">체험단<\/span>/);
  assert.match(main, /const valid = \[[^\]]*'trials'/);
  assert.match(main, /'체험단':'trials'/);
  assert.match(main, /params\.get\('tab'\)/);
  assert.match(main, /trialDetailOverlay: closeTrialDetail/);
});

test('rules: anyone may add a well-formed 체험단 item, only the admin may change it', () => {
  const rules = read('firestore.rules');
  assert.match(rules, /match \/trialCampaigns\/\{id\} \{\s*allow read: if true;\s*allow create: if trialOk\(\);\s*allow update: if trialOk\(\) && adminProvenNow\('trialCampaigns', id\);\s*allow delete: if adminProvenNow\('trialCampaigns', id\);/);
  assert.match(rules, /hasOnly\(\['category', 'name', 'summary', 'link'/);
});

test('체험단 목록: 테이블, 마감 지난 글 숨김, 최신순', async () => {
  const { readFileSync } = await import('node:fs');
  const view = readFileSync(new URL('../web/src/features/trials/view.js', import.meta.url), 'utf8');
  assert.match(view, /<table class="list-table trial-list-table">/);
  assert.doesNotMatch(view, /지난 체험단/);
  assert.match(view, /sortTrials\(trialState\.items\)\.filter\(i=>isTrialOpen\(i, today\)\)/);
  const items = [
    { id:'a', collectedAt:'2026-12-10', createdAt:'2026-12-10T01:00:00Z' },
    { id:'b', collectedAt:'2026-12-17', createdAt:'2026-12-17T01:00:00Z' },
    { id:'c', collectedAt:'2026-12-17', createdAt:'2026-12-17T05:00:00Z' },
  ];
  assert.deepEqual(sortTrials(items).map(i=>i.id), ['c','b','a']);
  assert.equal(isTrialOpen({ deadline:'2026-12-16' }, '2026-12-17'), false);
  assert.equal(isTrialOpen({ deadline:'2026-12-17' }, '2026-12-17'), true);
});
