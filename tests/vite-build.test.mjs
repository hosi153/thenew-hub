// Stage 2 (docs/PERFORMANCE_REFACTORING_PLAN.md) — verifies the parallel Vite
// build under web/ actually produces a working, deployable bundle, without
// touching or depending on anything about the currently-live root index.html.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';

const root = new URL('..', import.meta.url).pathname;
const distDir = join(root, 'dist');

test('vite build succeeds and produces dist/', () => {
  execFileSync('npx', ['vite', 'build'], { cwd: root, stdio: 'pipe' });
  assert.ok(existsSync(join(distDir, 'index.html')), 'dist/index.html should exist after build');
});

test('build output references hashed CSS and JS assets that actually exist', () => {
  const html = readFileSync(join(distDir, 'index.html'), 'utf8');
  const cssMatch = html.match(/assets\/(index-[\w-]+\.css)/);
  const jsMatch = html.match(/assets\/(index-[\w-]+\.js)/);
  assert.ok(cssMatch, 'index.html should link a hashed CSS bundle');
  assert.ok(jsMatch, 'index.html should reference a hashed JS bundle');
  assert.ok(existsSync(join(distDir, 'assets', cssMatch[1])), 'referenced CSS file should exist on disk');
  assert.ok(existsSync(join(distDir, 'assets', jsMatch[1])), 'referenced JS file should exist on disk');
});

test('every inline onclick/oninput/onchange handler function is exposed on window in the bundle', () => {
  const webHtml = readFileSync(join(root, 'web', 'index.html'), 'utf8');
  const handlerAttrs = [...webHtml.matchAll(/\son(?:click|input|change|submit)="([^"]+)"/g)].map((m) => m[1]);
  const fnNames = new Set();
  handlerAttrs.forEach((h) => {
    const m = h.match(/^([a-zA-Z_$][a-zA-Z0-9_$]*)\s*\(/);
    if (m) fnNames.add(m[1]);
  });
  assert.ok(fnNames.size > 0, 'expected to find inline handler function references in web/index.html');

  const assetFiles = readdirSync(join(distDir, 'assets'));
  const jsFile = assetFiles.find((f) => f.endsWith('.js'));
  assert.ok(jsFile, 'built JS bundle should exist');
  const js = readFileSync(join(distDir, 'assets', jsFile), 'utf8');

  const missing = [...fnNames].filter((name) => !new RegExp(`window\\.${name}\\s*=`).test(js));
  assert.deepEqual(missing, [], `these inline-handler functions are not exposed on window in the built bundle: ${missing.join(', ')}`);
});

test('HTML element ids in the Vite entry are unique (same invariant as the live index.html)', () => {
  const webHtml = readFileSync(join(root, 'web', 'index.html'), 'utf8');
  const staticMarkup = webHtml.replace(/<script\b[\s\S]*?<\/script>/gi, '');
  const ids = [...staticMarkup.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]);
  const duplicates = ids.filter((id, index) => ids.indexOf(id) !== index);
  assert.deepEqual([...new Set(duplicates)], []);
});

test('stage 3 schedule feature owns its API, state, and view modules', () => {
  const main = readFileSync(join(root, 'web', 'src', 'main.js'), 'utf8');
  const api = readFileSync(join(root, 'web', 'src', 'features', 'schedule', 'api.js'), 'utf8');
  const state = readFileSync(join(root, 'web', 'src', 'features', 'schedule', 'state.js'), 'utf8');
  const view = readFileSync(join(root, 'web', 'src', 'features', 'schedule', 'view.js'), 'utf8');

  assert.match(main, /from '\.\/features\/schedule\/state\.js'/);
  assert.match(main, /from '\.\/features\/schedule\/view\.js'/);
  assert.doesNotMatch(main, /let halls\s*=|let hallPage\s*=|let hallFilter\s*=/);
  assert.match(api, /const COLLECTION = 'hallSchedule'/);
  assert.match(state, /export const scheduleState/);
  assert.match(view, /export async function initializeSchedules/);
  assert.match(view, /document\.getElementById\('hallForm'\)\.addEventListener\('submit'/);
});

test('stage 3 matching-code feature owns its API, state, and view modules', () => {
  const main = readFileSync(join(root, 'web', 'src', 'main.js'), 'utf8');
  const api = readFileSync(join(root, 'web', 'src', 'features', 'codes', 'api.js'), 'utf8');
  const state = readFileSync(join(root, 'web', 'src', 'features', 'codes', 'state.js'), 'utf8');
  const view = readFileSync(join(root, 'web', 'src', 'features', 'codes', 'view.js'), 'utf8');

  assert.match(main, /from '\.\/features\/codes\/state\.js'/);
  assert.match(main, /from '\.\/features\/codes\/view\.js'/);
  assert.doesNotMatch(main, /let codes\s*=|let codePage\s*=|let codeFilter\s*=/);
  assert.match(api, /const COLLECTION = 'matchingCodes'/);
  assert.match(state, /export const matchingCodeState/);
  assert.match(view, /export async function initializeMatchingCodes/);
  assert.match(view, /document\.getElementById\('codeForm'\)\.addEventListener\('submit'/);
});

test('stage 3 checklist feature owns its API, state, and view modules', () => {
  const main = readFileSync(join(root, 'web', 'src', 'main.js'), 'utf8');
  const api = readFileSync(join(root, 'web', 'src', 'features', 'checklist', 'api.js'), 'utf8');
  const state = readFileSync(join(root, 'web', 'src', 'features', 'checklist', 'state.js'), 'utf8');
  const view = readFileSync(join(root, 'web', 'src', 'features', 'checklist', 'view.js'), 'utf8');

  assert.match(main, /from '\.\/features\/checklist\/state\.js'/);
  assert.match(main, /from '\.\/features\/checklist\/view\.js'/);
  assert.doesNotMatch(main, /let checklists\s*=|let viewingChecklistId\s*=|let editingChecklistId\s*=|const CHECKLIST_TEMPLATE\s*=/);
  assert.match(api, /const COLLECTION = 'prepChecklist'/);
  assert.match(state, /export const checklistState/);
  assert.match(view, /export async function initializeChecklists/);
  assert.match(view, /document\.getElementById\('checklistForm'\)\.addEventListener\('submit'/);
  assert.match(view, /const CHECKLIST_TEMPLATE = \[/);
});

test('stage 4: schedule, codes, and checklist share one collection-repository data layer', () => {
  const repository = readFileSync(join(root, 'web', 'src', 'data', 'collection-repository.js'), 'utf8');
  assert.match(repository, /export function createCollectionRepository\(collectionName\)/);
  assert.match(repository, /isEmpty\(\)/);
  assert.match(repository, /async seed\(items\)/);
  assert.match(repository, /async loadPage\(/);
  assert.match(repository, /async loadAll\(\)/);
  assert.match(repository, /createId\(\)/);
  assert.match(repository, /save\(id, data, onStatus\)/);
  assert.match(repository, /delete\(id, onStatus\)/);

  const scheduleApi = readFileSync(join(root, 'web', 'src', 'features', 'schedule', 'api.js'), 'utf8');
  const codesApi = readFileSync(join(root, 'web', 'src', 'features', 'codes', 'api.js'), 'utf8');
  const checklistApi = readFileSync(join(root, 'web', 'src', 'features', 'checklist', 'api.js'), 'utf8');

  [scheduleApi, codesApi, checklistApi].forEach((source) => {
    assert.match(source, /from '\.\.\/\.\.\/data\/collection-repository\.js'/);
    assert.match(source, /createCollectionRepository\(COLLECTION\)/);
  });

  // Each feature's api.js should no longer hand-roll its own Firestore
  // existence-check / batch-seed / save / delete logic — that now lives
  // once in collection-repository.js.
  [scheduleApi, codesApi, checklistApi].forEach((source) => {
    assert.doesNotMatch(source, /db\.batch\(\)/);
    assert.doesNotMatch(source, /writeWithFallback\(collectionName|writeWithFallback\(COLLECTION,/);
  });
});

test('stage 4: loadAll() de-duplicates concurrent calls and caches the last result', () => {
  const repository = readFileSync(join(root, 'web', 'src', 'data', 'collection-repository.js'), 'utf8');
  assert.match(repository, /let inFlightLoadAll/);
  assert.match(repository, /let lastLoadAllResult/);
  assert.match(repository, /if\(inFlightLoadAll\) return inFlightLoadAll;/);
  assert.match(repository, /if\(lastLoadAllResult\) return lastLoadAllResult\.slice\(\);/);
  assert.match(repository, /invalidateLoadAllCache/);
});

test('stage 4: required Firestore composite/range indexes are documented', () => {
  const indexDocsPath = join(root, 'docs', 'FIRESTORE_INDEXES.md');
  assert.ok(existsSync(indexDocsPath), 'docs/FIRESTORE_INDEXES.md should exist');
  const content = readFileSync(indexDocsPath, 'utf8');
  assert.match(content, /hallSchedule/);
  assert.match(content, /matchingCodes/);
  assert.match(content, /datetime/);
});

test('stage 5: search inputs are debounced instead of re-rendering on every keystroke', () => {
  const webHtml = readFileSync(join(root, 'web', 'index.html'), 'utf8');
  assert.match(webHtml, /id="hallSearch"[^>]*oninput="handleHallSearchInput\(\)"/);
  assert.match(webHtml, /id="codeSearch"[^>]*oninput="handleCodeSearchInput\(\)"/);

  const debounceUtil = readFileSync(join(root, 'web', 'src', 'ui', 'debounce.js'), 'utf8');
  assert.match(debounceUtil, /export function debounce\(fn, wait = 150\)/);

  const scheduleView = readFileSync(join(root, 'web', 'src', 'features', 'schedule', 'view.js'), 'utf8');
  const codesView = readFileSync(join(root, 'web', 'src', 'features', 'codes', 'view.js'), 'utf8');
  assert.match(scheduleView, /from '\.\.\/\.\.\/ui\/debounce\.js'/);
  assert.match(scheduleView, /export const handleHallSearchInput = debounce\(/);
  assert.match(codesView, /from '\.\.\/\.\.\/ui\/debounce\.js'/);
  assert.match(codesView, /export const handleCodeSearchInput = debounce\(/);
});

test('stage 5 (reverted): list renders always write fresh markup to the DOM after save/delete (no stale-cache regression)', () => {
  // A markup-memoization optimization was tried here and reverted after it
  // was reported to cause "have to refresh to see my save" on real devices —
  // most likely interacting badly with the focus/visibilitychange-triggered
  // re-render in main.js (forceRerenderIfReady) around iOS keyboard dismiss
  // timing. Correctness matters far more than skipping a redundant innerHTML
  // write for this list size, so these guards must NOT be reintroduced.
  const scheduleView = readFileSync(join(root, 'web', 'src', 'features', 'schedule', 'view.js'), 'utf8');
  const codesView = readFileSync(join(root, 'web', 'src', 'features', 'codes', 'view.js'), 'utf8');
  const checklistView = readFileSync(join(root, 'web', 'src', 'features', 'checklist', 'view.js'), 'utf8');

  [scheduleView, codesView, checklistView].forEach((source) => {
    assert.doesNotMatch(source, /lastHallListHtml|lastCodeListHtml|lastChecklistListHtml/);
  });
  assert.match(scheduleView, /element\.innerHTML = html;/);
  assert.match(codesView, /element\.innerHTML = html;/);
});

test('stage 5: calendar cache is only invalidated at genuine data-mutation points, not on every render', () => {
  const scheduleView = readFileSync(join(root, 'web', 'src', 'features', 'schedule', 'view.js'), 'utf8');
  const main = readFileSync(join(root, 'web', 'src', 'main.js'), 'utf8');

  // resetScheduleCalendarCache() must NOT appear inside renderHalls() or
  // renderCalendar() themselves — only around save/delete/full-load/patch
  // completion, where the underlying data actually changed.
  const renderHallsBody = scheduleView.slice(
    scheduleView.indexOf('export function renderHalls()'),
    scheduleView.indexOf('export const handleHallSearchInput'),
  );
  assert.doesNotMatch(renderHallsBody, /resetScheduleCalendarCache\(\)/);

  const renderCalendarBody = scheduleView.slice(
    scheduleView.indexOf('export async function renderCalendar()'),
    scheduleView.indexOf('export function calSelectDate'),
  );
  assert.doesNotMatch(renderCalendarBody, /resetScheduleCalendarCache\(\)/);

  // It *should* be called after data-mutating operations.
  const callSites = [...scheduleView.matchAll(/resetScheduleCalendarCache\(\);/g)].length
    + [...main.matchAll(/resetScheduleCalendarCache\(\);/g)].length;
  assert.ok(callSites >= 3, `expected calendar cache invalidation at save/delete/patch sites, found ${callSites}`);
});

test('stage 5: virtual scrolling decision is documented with a re-evaluation trigger', () => {
  const plan = readFileSync(join(root, 'docs', 'PERFORMANCE_REFACTORING_PLAN.md'), 'utf8');
  assert.match(plan, /가상 스크롤 도입 여부 판단/);
  assert.match(plan, /지금은 도입하지 않는다/);
  assert.match(plan, /재검토 조건/);
});

test('stage 5: modal focus management, keyboard handling, and reduced-motion are covered', () => {
  const modal = readFileSync(join(root, 'web', 'src', 'ui', 'modal.js'), 'utf8');
  assert.match(modal, /setAttribute\('aria-hidden','false'\)/);
  assert.match(modal, /setAttribute\('aria-hidden','true'\)/);
  assert.match(modal, /\.focus\(\)/);
  assert.match(modal, /addEventListener\('keydown'/);

  const css = readFileSync(join(root, 'web', 'src', 'style.css'), 'utf8');
  assert.match(css, /prefers-reduced-motion\s*:\s*reduce/);
});

test('bugfix: saving/deleting a hall schedule refreshes whichever view (list or calendar) is actually on screen', () => {
  // Calendar is the default schedule view. renderHalls() alone only updates
  // the (possibly hidden) list markup — if renderCalendar() isn't also
  // called when the calendar is the active view, a save/delete looks like
  // it silently did nothing until the page is manually reloaded.
  const scheduleView = readFileSync(join(root, 'web', 'src', 'features', 'schedule', 'view.js'), 'utf8');
  assert.match(scheduleView, /function refreshHallView\(\)\{[\s\S]*?renderHalls\(\);[\s\S]*?if\(scheduleState\.view==='calendar'\) renderCalendar\(\);[\s\S]*?\}/);

  const deleteBody = scheduleView.slice(
    scheduleView.indexOf('export async function requestDeleteHall()'),
    scheduleView.indexOf('export function openHallModal'),
  );
  assert.match(deleteBody, /refreshHallView\(\);/);
  assert.doesNotMatch(deleteBody, /\brenderHalls\(\);/);

  const submitBody = scheduleView.slice(scheduleView.indexOf("addEventListener('submit'"));
  assert.match(submitBody, /refreshHallView\(\);/);
});

test('bugfix: the floating "+" button does not cover list content on the pages it appears on', () => {
  const css = readFileSync(join(root, 'web', 'src', 'style.css'), 'utf8');
  // The FAB is fixed at bottom:150px and is 54px tall, so it occupies the
  // 150-204px band above the viewport bottom. The two pages it shows on
  // need extra bottom clearance beyond the base nav padding so a fully
  // scrolled list doesn't end up hidden behind it.
  assert.match(css, /#page-halls,\s*#page-codes\{\s*padding-bottom:90px;\s*\}/);
});

test('bugfix: the checklist form no longer has a nested inner scroll fighting the outer modal scroll', () => {
  const webHtml = readFileSync(join(root, 'web', 'index.html'), 'utf8');
  const formWrapper = webHtml.slice(
    webHtml.indexOf('id="ck_public"'),
    webHtml.indexOf('id="checklistFormTable"'),
  );
  assert.doesNotMatch(formWrapper, /max-height/);
  assert.doesNotMatch(formWrapper, /overflow-y:auto/);
});

test('bugfix: the matching-code list table does not cause horizontal scroll on narrow screens', () => {
  const codesView = readFileSync(join(root, 'web', 'src', 'features', 'codes', 'view.js'), 'utf8');
  assert.match(codesView, /class="table-wrap code-table-wrap"/);
  assert.match(codesView, /class="list-table code-list-table"/);

  // The 짝꿍코드 value itself was deliberately removed from the list view —
  // it's only shown after tapping into the detail modal — so the table
  // should only have 3 columns (vendor/category/sharer) now.
  assert.match(codesView, /<thead><tr><th>업체명<\/th><th>카테고리<\/th><th>공유자<\/th><\/tr><\/thead>/);
  const rowMarkup = codesView.slice(codesView.indexOf('const rows = list.map'), codesView.indexOf('const footer ='));
  assert.doesNotMatch(rowMarkup, /item\.code/);

  const css = readFileSync(join(root, 'web', 'src', 'style.css'), 'utf8');
  assert.match(css, /\.code-table-wrap\{\s*overflow-x:hidden;\s*\}/);
  assert.match(css, /table\.code-list-table\{\s*table-layout:fixed;\s*white-space:normal;\s*\}/);
  for(let column = 1; column <= 3; column++){
    assert.match(css, new RegExp(`table\\.code-list-table td:nth-child\\(${column}\\)\\{\\s*width:`));
  }
});

test('feature: checklist has a 스튜디오 name field at the top of the photography section', () => {
  const checklistView = readFileSync(join(root, 'web', 'src', 'features', 'checklist', 'view.js'), 'utf8');
  const photoSection = checklistView.slice(
    checklistView.indexOf("section:'📸 웨딩촬영 (스튜디오)'"),
    checklistView.indexOf("section:'💒 본식"),
  );
  const firstItemLine = photoSection.split('\n').find((line) => line.includes('key:'));
  assert.match(firstItemLine, /key:'studio', label:'스튜디오'/);
});

test('feature: "촬영 정보 가져오기" button copies studio dress/makeup/suit answers into the ceremony fields', () => {
  const checklistView = readFileSync(join(root, 'web', 'src', 'features', 'checklist', 'view.js'), 'utf8');
  assert.match(checklistView, /onclick="ckImportShootInfo\(\)"/);
  assert.match(checklistView, /export function ckImportShootInfo\(\)/);
  const fnBody = checklistView.slice(
    checklistView.indexOf('export function ckImportShootInfo()'),
    checklistView.indexOf('export function ckImportShootInfo()') + 700,
  );
  assert.match(fnBody, /\['shootDress','dress'\]/);
  assert.match(fnBody, /\['shootMakeup','makeup'\]/);
  assert.match(fnBody, /\['shootSuit','suit'\]/);

  const main = readFileSync(join(root, 'web', 'src', 'main.js'), 'utf8');
  assert.match(main, /window\.ckImportShootInfo = ckImportShootInfo;/);
});

test('feature: Instagram-share list exists with 닉네임/인스타 아이디/업로드 fields, sorted newest-first', () => {
  const webHtml = readFileSync(join(root, 'web', 'index.html'), 'utf8');
  assert.match(webHtml, /data-subpage="insta"/);
  assert.match(webHtml, /id="sub-insta"/);
  assert.match(webHtml, /id="instaList"/);
  assert.match(webHtml, /id="instaFormOverlay"/);
  assert.match(webHtml, /id="instaDetailOverlay"/);
  assert.match(webHtml, /id="insta_d_open"[^>]*target="_blank"/);

  const state = readFileSync(join(root, 'web', 'src', 'features', 'insta', 'state.js'), 'utf8');
  assert.match(state, /export const instaState/);

  const api = readFileSync(join(root, 'web', 'src', 'features', 'insta', 'api.js'), 'utf8');
  assert.match(api, /const COLLECTION = 'instaShares'/);

  const view = readFileSync(join(root, 'web', 'src', 'features', 'insta', 'view.js'), 'utf8');
  assert.match(view, /export async function initializeInstaShares/);
  assert.match(view, /export function renderInstaList/);
  assert.match(view, /document\.getElementById\('instaForm'\)\.addEventListener\('submit'/);
  // must sort by the auto-recorded createdAt, newest first — not by a
  // user-editable field that could be gamed to sit at the top
  assert.match(view, /\(b\.createdAt\|\|''\)\.localeCompare\(a\.createdAt\|\|''\)/);
  // Instagram URLs/@-handles pasted into the id field must be normalized
  // down to a bare username before being stored/linked.
  assert.match(view, /function normalizeInstaId/);
  assert.match(view, /https:\/\/www\.instagram\.com\/\$\{encodeURIComponent\(item\.instaId\)\}/);
  // launch seed data
  assert.match(view, /const SEED_INSTA = \[/);
  const seedCount = (view.match(/id:'insta_seed_\d+'/g) || []).length;
  assert.ok(seedCount >= 53, `expected at least 53 seeded insta entries, found ${seedCount}`);

  const main = readFileSync(join(root, 'web', 'src', 'main.js'), 'utf8');
  assert.match(main, /initializeInstaShares\(\)/);
  assert.match(main, /renderInstaList\(\);/);
  assert.match(main, /action==='insta-detail'\) openInstaDetail\(target\.dataset\.id\)/);
  assert.match(main, /function resolveSubKey/);
  assert.match(main, /subName==='checklist' && subId/);
});

test('bugfix: insta share list wraps long underscore-heavy handles instead of overflowing horizontally', () => {
  const css = readFileSync(join(root, 'web', 'src', 'style.css'), 'utf8');
  const instaCols = css.slice(css.indexOf('table.insta-list-table th:nth-child(1)'), css.indexOf('table.insta-list-table th:nth-child(3)'));
  // overflow-wrap:anywhere breaks a long underscore-joined handle only when it
  // can't fit; break-all (2026-12-17 2차) split ordinary handles mid-word on
  // narrow screens, so it must not come back.
  assert.match(instaCols, /overflow-wrap:anywhere/);
  assert.doesNotMatch(instaCols, /word-break:break-all/);
  // the date column keeps one line so it never overlaps the nickname
  assert.match(css, /table\.insta-list-table td:nth-child\(3\)\{[^}]*white-space:nowrap/);
});

test('bugfix: seeded insta entries sort newest-first matching the order the person pasted them in (bottom of their list = most recent)', () => {
  const view = readFileSync(join(root, 'web', 'src', 'features', 'insta', 'view.js'), 'utf8');
  const seedBlock = view.slice(view.indexOf('const SEED_INSTA = ['), view.indexOf('];', view.indexOf('const SEED_INSTA = [')));
  const rows = [...seedBlock.matchAll(/id:'(insta_seed_\d+)'[\s\S]*?createdAt:'([^']*)'/g)];
  assert.ok(rows.length >= 53, `expected at least 53 seed rows, found ${rows.length}`);
  // createdAt must be strictly increasing by seed index — the person's
  // pasted list went oldest (top) to newest (bottom), so insta_seed_1 needs
  // the earliest timestamp and the last one the latest, or a fresh load
  // would put the wrong person at the top of the "newest first" list.
  for(let i = 1; i < rows.length; i++){
    assert.ok(rows[i][2] > rows[i-1][2], `insta_seed_${i+1}'s createdAt should be later than insta_seed_${i}'s`);
  }
});

test('feature: partner list clearly discloses it is not an official 더뉴컨벤션 partnership', () => {
  const webHtml = readFileSync(join(root, 'web', 'index.html'), 'utf8');
  const partnersMenu = webHtml.slice(
    webHtml.indexOf('id="partners-menu"'),
    webHtml.indexOf('id="partners-menu"') + 1200,
  );
  assert.match(partnersMenu, /공식 제휴가 아닌/);
  assert.match(partnersMenu, /오픈카톡방 운영자 개인/);
});

test('feature: partner list is ordered with requested businesses pinned to the top', () => {
  const webHtml = readFileSync(join(root, 'web', 'index.html'), 'utf8');
  const ids = [...webHtml.matchAll(/data-partner="([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(
    ids.slice(0, 5),
    ['dailyclean', 'hanbok', 'daege', 'daegeretouch', 'onto'],
    '매일크린/느와한복/Marée 마레(구 대게 사진관)/대부 보정공장/온투필름 순으로 최상단에 있어야 함',
  );
});

test('feature: 매일크린 (move-in cleaning) partner entry is registered with rates and contact', () => {
  const webHtml = readFileSync(join(root, 'web', 'index.html'), 'utf8');
  assert.match(webHtml, /data-partner="dailyclean"/);
  assert.match(webHtml, /id="partner-dailyclean"/);
  assert.match(webHtml, /매일크린/);
  assert.match(webHtml, /010-4514-1729/);
  assert.match(webHtml, /http:\/\/pf\.kakao\.com\/_jCLxan\/chat/);
  assert.match(webHtml, /유리막 코팅/);
  // spot-check a couple of the discounted rates
  assert.match(webHtml, /16만원 → <b>14만원<\/b>/);
  assert.match(webHtml, /12,000원 → <b>11,000원<\/b>/);
});

test('feature: every partner detail page gets a shareable #partners/<id> link, not just the newest one', () => {
  const main = readFileSync(join(root, 'web', 'src', 'main.js'), 'utf8');
  assert.match(main, /if\(page==='partners'\)\{[\s\S]*?openPartner\(resolvePartnerKey\(decodeURIComponent\(sub\)\)\)/);
  assert.match(main, /function ensurePartnerLinkButton\(subpageEl, partnerId\)/);
  assert.match(main, /async function copyPartnerLink\(partnerId\)/);
  assert.match(main, /#partners\/\$\{encodeURIComponent\(seqOf\('#partner-'\+partnerId\)\|\|partnerId\)\}/);
  // The link icon is appended next to the partner name (first <h3>), not as
  // a separate full-width block button — small icon, inline with the title.
  const injectorBody = main.slice(
    main.indexOf('function ensurePartnerLinkButton(subpageEl, partnerId)'),
    main.indexOf('async function copyPartnerLink'),
  );
  assert.match(injectorBody, /subpageEl\.querySelector\('h3'\)/);
  assert.match(injectorBody, /heading\.appendChild\(btn\);/);
  assert.doesNotMatch(injectorBody, /btn-block/);

  const css = readFileSync(join(root, 'web', 'src', 'style.css'), 'utf8');
  assert.match(css, /\.partner-link-btn\{/);

  // openPartner() must call the injector for whichever partner was opened,
  // so this isn't something that only works for one hardcoded id.
  const openPartnerBody = main.slice(main.indexOf('function openPartner(name)'), main.indexOf('function openPartner(name)') + 400);
  assert.match(openPartnerBody, /ensurePartnerLinkButton\(target, name\);/);

  // every data-partner id in the list must have a matching detail subpage
  const webHtml = readFileSync(join(root, 'web', 'index.html'), 'utf8');
  const ids = [...webHtml.matchAll(/data-partner="([^"]+)"/g)].map((m) => m[1]);
  assert.ok(ids.length >= 14, `expected at least 14 partners, found ${ids.length}`);
  ids.forEach((id) => {
    assert.match(webHtml, new RegExp(`id="partner-${id}"`));
  });
});

test('feature: checklist entries have a shareable deep-link URL', () => {
  const main = readFileSync(join(root, 'web', 'src', 'main.js'), 'utf8');
  // #more/checklist and #more/checklist/<id> must both be recognized by the
  // deep-link router, and a pending entry id must be opened only after
  // checklist data has actually loaded (not synchronously at parse time).
  assert.match(main, /function resolveSubKey/);
  assert.match(main, /let pendingChecklistDeepLinkId = null;/);
  assert.match(main, /pendingChecklistDeepLinkId = decodeURIComponent\(subId\);/);
  const initBody = main.slice(main.indexOf('async function init()'), main.indexOf('async function init()') + 4000);
  assert.match(initBody, /if\(pendingChecklistDeepLinkId\)\{[\s\S]*?openChecklistDetail\(targetId\);/);

  const checklistView = readFileSync(join(root, 'web', 'src', 'features', 'checklist', 'view.js'), 'utf8');
  assert.match(checklistView, /export async function copyChecklistLink\(\)/);
  assert.match(checklistView, /#more\/5\/\$\{encodeURIComponent\(item\.id\)\}/);

  const webHtml = readFileSync(join(root, 'web', 'index.html'), 'utf8');
  assert.match(webHtml, /onclick="copyChecklistLink\(\)"/);
});

test('feature: parking page includes the Ewha Womans University Seoul Hospital overflow-parking guide', () => {
  assert.ok(existsSync(join(root, 'web', 'public', 'images', 'parking-hospital-guide-1.jpg')));
  assert.ok(existsSync(join(root, 'web', 'public', 'images', 'parking-hospital-guide-2.jpg')));

  const webHtml = readFileSync(join(root, 'web', 'index.html'), 'utf8');
  const parkingSection = webHtml.slice(
    webHtml.indexOf('id="sub-parking"'),
    webHtml.indexOf('id="sub-checklist"'),
  );
  assert.match(parkingSection, /이대서울병원/);
  assert.match(parkingSection, /C관 엘리베이터/);
  assert.match(parkingSection, /src="\/images\/parking-hospital-guide-1\.jpg"/);
  assert.match(parkingSection, /src="\/images\/parking-hospital-guide-2\.jpg"/);
  // both images need meaningful alt text for accessibility, not empty/filename-only
  const img1Tag = parkingSection.match(/<img[^>]*parking-hospital-guide-1[^>]*>/)[0];
  const img2Tag = parkingSection.match(/<img[^>]*parking-hospital-guide-2[^>]*>/)[0];
  assert.match(img1Tag, /alt="[^"]{20,}"/);
  assert.match(img2Tag, /alt="[^"]{20,}"/);

  // Vite must rewrite the root-absolute /images/... paths to the configured
  // base at build time, or they'd 404 once deployed under the Pages
  // project subpath (e.g. /thenew-hub/).
  execFileSync('npx', ['vite', 'build'], { cwd: root, stdio: 'pipe' });
  const distHtml = readFileSync(join(root, 'dist', 'index.html'), 'utf8');
  assert.match(distHtml, /src="\.\/images\/parking-hospital-guide-1\.jpg"/);
  assert.match(distHtml, /src="\.\/images\/parking-hospital-guide-2\.jpg"/);
});

test('feature: parking rates are shown separately for 더뉴컨벤션 and 이대서울병원 (different fee structures)', () => {
  const webHtml = readFileSync(join(root, 'web', 'index.html'), 'utf8');
  const parkingSection = webHtml.slice(
    webHtml.indexOf('id="sub-parking"'),
    webHtml.indexOf('id="sub-checklist"'),
  );
  assert.match(parkingSection, /더뉴컨벤션 주차장[\s\S]{0,60}2시간 무료 \/ 30분\(기본\) 3,000원 \/ 이후 10분당 1,000원/);
  assert.match(parkingSection, /이대서울병원 주차장[\s\S]{0,60}2시간 무료 \/ 30분\(기본\) 3,000원 \/ 이후 10분당 1,000원/);
});

test('feature: bouquet page embeds the vendor-provided photo catalog locally instead of only linking out to Notion', () => {
  const webHtml = readFileSync(join(root, 'web', 'index.html'), 'utf8');
  const bouquetSection = webHtml.slice(
    webHtml.indexOf('id="sub-bouquet"'),
    webHtml.indexOf('id="sub-parking"'),
  );
  assert.match(bouquetSection, /기본 라인 \(별도 추가금 없음\)/);
  assert.match(bouquetSection, /프리미엄 라인 \(15만원 추가금\)/);
  assert.match(bouquetSection, /src="\/images\/bouquet\/basic\/2-1\.jpg"/);
  assert.match(bouquetSection, /src="\/images\/bouquet\/premium\/32-1\.jpg"/);

  const basicCount = (bouquetSection.match(/\/images\/bouquet\/basic\//g) || []).length;
  const premiumCount = (bouquetSection.match(/\/images\/bouquet\/premium\//g) || []).length;
  assert.strictEqual(basicCount, 27, `expected 27 basic-line bouquet photos, found ${basicCount}`);
  assert.strictEqual(premiumCount, 12, `expected 12 premium-line bouquet photos, found ${premiumCount}`);

  const css = readFileSync(join(root, 'web', 'src', 'style.css'), 'utf8');
  assert.match(css, /\.bq-grid\{/);

  // base:'./' must rewrite these to relative paths at build time too
  execFileSync('npx', ['vite', 'build'], { cwd: root, stdio: 'pipe' });
  const distHtml = readFileSync(join(root, 'dist', 'index.html'), 'utf8');
  assert.match(distHtml, /src="\.\/images\/bouquet\/basic\/2-1\.jpg"/);
  const distBasicDir = join(root, 'dist', 'images', 'bouquet', 'basic');
  const distPremiumDir = join(root, 'dist', 'images', 'bouquet', 'premium');
  assert.strictEqual(readdirSync(distBasicDir).length, 27);
  assert.strictEqual(readdirSync(distPremiumDir).length, 12);
});

test('feature: tapping any bouquet thumbnail opens it full-size in a lightbox', () => {
  const webHtml = readFileSync(join(root, 'web', 'index.html'), 'utf8');
  assert.match(webHtml, /id="bqLightboxOverlay"/);
  assert.match(webHtml, /id="bqLightboxImg"/);
  assert.match(webHtml, /onclick="closeBouquetLightbox\(\)"/);

  const bouquetSection = webHtml.slice(
    webHtml.indexOf('id="sub-bouquet"'),
    webHtml.indexOf('id="sub-parking"'),
  );
  const bouquetImgCount = (bouquetSection.match(/<img src="\/images\/bouquet\//g) || []).length;
  const zoomableCount = (bouquetSection.match(/data-action="bouquet-zoom"/g) || []).length;
  assert.strictEqual(zoomableCount, bouquetImgCount, 'every bouquet thumbnail should be zoomable, not just some');
  assert.ok(bouquetImgCount >= 39, `expected at least 39 bouquet photos, found ${bouquetImgCount}`);

  const main = readFileSync(join(root, 'web', 'src', 'main.js'), 'utf8');
  assert.match(main, /action==='bouquet-zoom'\) openBouquetLightbox\(target\.src, target\.alt\)/);
  assert.match(main, /function openBouquetLightbox\(src, alt\)/);
  assert.match(main, /window\.closeBouquetLightbox = closeBouquetLightbox;/);
  // clicking the dark backdrop (not the image itself) should also close it,
  // same as every other overlay in the app
  assert.match(main, /bqLightboxOverlay: closeBouquetLightbox/);
});

test('feature: 디자인바이리본 (invitation design) partner entry is registered with pricing, benefit, contact, and sample sheets', () => {
  const webHtml = readFileSync(join(root, 'web', 'index.html'), 'utf8');
  assert.match(webHtml, /data-partner="reborn"/);
  assert.match(webHtml, /id="partner-reborn"/);
  assert.match(webHtml, /DESIGN BY REBORN/);
  assert.match(webHtml, /http:\/\/pf\.kakao\.com\/_xhJxejn/);
  assert.match(webHtml, /https:\/\/www\.instagram\.com\/design_by_reborn\//);
  assert.match(webHtml, /59,000원~/);
  assert.match(webHtml, /89,000원~/);
  assert.match(webHtml, /디자인 봉투 100매 증정/);

  const reborn = webHtml.slice(webHtml.indexOf('id="partner-reborn"'), webHtml.indexOf('id="partner-newbelle"'));
  // the vendor's "1단 세로"/"1단 가로" sheets and "1단 세로형"/"1단 가로형" sheets
  // turned out to show the same designs re-exported in a different sheet
  // template, so only the (nicer-looking) "~형" versions are kept — 4 sheets
  // total, not 6, and the old duplicate labels/files must be gone entirely.
  const labels = ['1단-가로형', '1단-세로형', '2단-세로형', '2단-가로형'];
  for(const label of labels){
    assert.match(reborn, new RegExp(`src="/images/partners/reborn/${label}\\.jpg"`));
  }
  assert.doesNotMatch(reborn, /partners\/reborn\/1단-세로\.jpg/);
  assert.doesNotMatch(reborn, /partners\/reborn\/1단-가로\.jpg/);
  assert.ok(!existsSync(join(root, 'web', 'public', 'images', 'partners', 'reborn', '1단-세로.jpg')));
  assert.ok(!existsSync(join(root, 'web', 'public', 'images', 'partners', 'reborn', '1단-가로.jpg')));
  // every sample image must still be tappable (reuses the bouquet lightbox),
  // and 1단/2단 are each grouped into one side-by-side 2-column row (not
  // four separate single-image rows) using the "tall sheet" treatment so
  // the catalog isn't cropped away
  const zoomCount = (reborn.match(/data-action="bouquet-zoom"/g) || []).length;
  assert.strictEqual(zoomCount, 4);
  const tall2colCount = (reborn.match(/class="bq-grid bq-grid-tall-2col"/g) || []).length;
  assert.strictEqual(tall2colCount, 2, 'expected one 2-column row for 1단 and one for 2단');
  assert.match(reborn, /<div class="bq-item-label">1단<\/div>/);
  assert.match(reborn, /<div class="bq-item-label">2단<\/div>/);
  assert.match(reborn, /모든 디자인의 저작권은 디자인바이리본에 있습니다/);
  // couples contacting the vendor need to mention this came from the venue's
  // channel, and it's meant to stand out, so it must actually be bolded
  assert.match(reborn, /<b>연락 시 "더뉴홀 채널 보고 연락드렸다"고 말씀해주세요\.<\/b>/);

  for(const label of labels){
    assert.ok(existsSync(join(root, 'web', 'public', 'images', 'partners', 'reborn', `${label}.jpg`)));
  }

  const css = readFileSync(join(root, 'web', 'src', 'style.css'), 'utf8');
  assert.match(css, /\.bq-grid-tall\{/);
});

test('뉴벨 에스테틱 제휴 페이지가 목록 끝에 추가되고 주요 정보를 포함한다', () => {
  const webHtml = readFileSync(join(root, 'web', 'index.html'), 'utf8');
  assert.match(webHtml, /data-partner="newbelle"/);
  assert.match(webHtml, /id="partner-newbelle"/);
  assert.ok(webHtml.indexOf('data-partner="newbelle"') > webHtml.indexOf('data-partner="reborn"'));
  const start = webHtml.indexOf('id="partner-newbelle"');
  const page = webHtml.slice(start, webHtml.indexOf('</section>', start));
  assert.match(page, /https:\/\/pf\.kakao\.com\/_xggZxhX/);
  assert.match(page, /더뉴톡방 제휴 보고 연락드렸다/);
  assert.match(page, /마곡중앙6로 11, 4층 407호/);
  for (const price of ['88만원', '99만원', '109만원', '123만원']) assert.ok(page.includes(price));
  assert.match(page, /선착순 <b>10명<\/b>/);
});

test('홀 기본정보에 장부·방명록·연회장 배정이, 주차 안내에 모청 수정 안내가 있다', () => {
  const html = readFileSync(join(root, 'web', 'index.html'), 'utf8');
  const hall = html.slice(html.indexOf('id="sub-hallinfo"'), html.indexOf('id="sub-terms"'));
  assert.match(hall, /축의금 장부/);
  assert.match(hall, /무지 방명록/);
  assert.match(hall, /1만원/);
  assert.match(hall, /랜덤 배정/);
  const park = html.slice(html.indexOf('id="sub-parking"'));
  assert.match(park, /모바일 청첩장에 주차 요금을 적으신 분들/);
});

test('식전영상·무빙포스터 제휴, 시안 사이트 링크, 양식 모음 링크, 이대 주차등록 문구', () => {
  const html = readFileSync(join(root, 'web', 'index.html'), 'utf8');
  assert.match(html, /data-partner="preview"/);
  assert.match(html, /data-partner="movingposter"/);
  const pv = html.slice(html.indexOf('id="partner-preview"'), html.indexOf('id="partner-movingposter"'));
  assert.match(pv, /30,000원/); assert.match(pv, /50,000원/); assert.match(pv, /youtube\.com\/@%EB%AC%B4%EB%93%9C%EC%95%A4%ED%81%B4%EB%A6%AD/); assert.match(pv, /취향 맞춤 제작[\s\S]*80,000원/);
  const mp = html.slice(html.indexOf('id="partner-movingposter"'), html.indexOf('</section>', html.indexOf('id="partner-movingposter"')));
  assert.match(mp, /9,900원/); assert.match(mp, /14,900원/); assert.match(mp, /youtube\.com\/@%EB%AC%B4%EB%93%9C%EC%95%A4%ED%81%B4%EB%A6%AD/);
  assert.match(html, /https:\/\/wedding-sian\.moodnclick\.workers\.dev/);
  assert.match(html, /1tQ8U4sji1emNSdj7GHET2zZOV3CaNZtDYX8NdWXQp1k/);
  assert.doesNotMatch(html, /1jAxdrIgNK4D1kvH8wnavUbHKs0d5DN9wPjcJSLi5-_w/);
  assert.match(html, /1, 2, 5층 태블릿 PC 주차등록 필수/);
});

test('bugfix: 저장·삭제는 REST 단일 경로로 확정하고, 읽기 경합으로 삭제된 항목이 되살아나지 않는다', () => {
  const rest = readFileSync(join(root, 'web', 'src', 'data', 'firestore-rest.js'), 'utf8');
  const repo = readFileSync(join(root, 'web', 'src', 'data', 'collection-repository.js'), 'utf8');
  const main = readFileSync(join(root, 'web', 'src', 'main.js'), 'utf8');
  // no SDK write (its hidden retry queue could land after a newer REST write)
  const writes = rest.slice(rest.indexOf('export async function writeWithFallback'), rest.indexOf('export async function firestoreRestList'));
  assert.doesNotMatch(writes, /db\.collection/);
  assert.match(writes, /firestoreRestExists/);
  assert.match(writes, /delete-not-applied/);
  assert.match(repo, /mutationEpoch/);
  assert.match(repo, /deletedIds/);
  assert.match(repo, /withoutDeleted\(snap\.docs/);
  assert.doesNotMatch(main, /ADMIN_PATCHES|applyPatches/);
});

test('주차 안내: 이대서울병원 안내 이미지 색상 버전 10장 모두 등록', () => {
  const html = readFileSync(join(root, 'web', 'index.html'), 'utf8');
  const variants = html.match(/\/images\/parking-variants\/guide-\d+\.jpg/g) || [];
  assert.equal(variants.length, 9);
  for (const v of variants) assert.ok(existsSync(join(root, 'web', 'public', v.slice(1))), v);
  assert.ok(existsSync(join(root, 'web', 'public', 'images', 'parking-hospital-guide-1.jpg')));
});

test('주차 안내 색상 버전 9장은 3열 그리드로 배치된다', () => {
  const html = readFileSync(join(root, 'web', 'index.html'), 'utf8');
  const css = readFileSync(join(root, 'web', 'src', 'style.css'), 'utf8');
  const grid = html.match(/<div class="parking-variant-grid">([\s\S]*?)<\/div>/)[1];
  assert.equal((grid.match(/<img /g) || []).length, 9);
  assert.match(css, /\.parking-variant-grid\{display:grid; grid-template-columns:repeat\(3,1fr\)/);
});

test('매일크린 유료 옵션 카드 (수전소독/컬비/새집증후군/마루광택코팅)', () => {
  const html = readFileSync(join(root, 'web', 'index.html'), 'utf8');
  const start = html.indexOf('id="partner-dailyclean"');
  const page = html.slice(start, html.indexOf('id="partner-reborn"'));
  assert.match(page, /유료 옵션/);
  assert.match(page, /수전소독[\s\S]*7만원[\s\S]*<b>4만원<\/b>/);
  assert.match(page, /컬비 사용[\s\S]*15만원/);
  assert.match(page, /새집증후군 시공[\s\S]*10만원~/);
  assert.match(page, /마루광택코팅[\s\S]*11,000원/);
});

test('매일크린 청소 안내 이미지 8장 등록 (2열 그리드, 확대 가능)', () => {
  const html = readFileSync(join(root, 'web', 'index.html'), 'utf8');
  const start = html.indexOf('id="partner-dailyclean"');
  const page = html.slice(start, html.indexOf('id="partner-reborn"'));
  const imgs = page.match(/\/images\/partners\/dailyclean\/0\d\.jpg/g) || [];
  assert.equal(imgs.length, 8);
  for (const v of imgs) assert.ok(existsSync(join(root, 'web', 'public', v.slice(1))), v);
  assert.equal((page.match(/data-action="bouquet-zoom"/g) || []).length, 8);
  assert.match(page, /partner-img-grid/);
});

test('매일크린 유료 옵션마다 설명이 포함된다', () => {
  const html = readFileSync(join(root, 'web', 'index.html'), 'utf8');
  const start = html.indexOf('<h3>유료 옵션</h3>');
  const card = html.slice(start, html.indexOf('</div>\n\n      <div class="card">\n        <h3>청소 안내</h3>', start));
  assert.equal((card.match(/<p class="muted"/g) || []).length, 4);
  assert.match(card, /물갈이/);
  assert.match(card, /헤파필터/);
  assert.match(card, /차폐식[\s\S]*광촉매[\s\S]*활성탄/);
  assert.match(card, /UV 베이스/);
});

test('카드 행(.row)의 한글이 단어 중간에서 줄바꿈되지 않는다', () => {
  const css = readFileSync(join(root, 'web', 'src', 'style.css'), 'utf8');
  assert.match(css, /\.card \.row span\{ word-break:keep-all; overflow-wrap:break-word; \}/);
});

test('식전영상·무빙포스터 문의 링크는 카카오톡 채널(_bFLmX)이다', () => {
  const html = readFileSync(join(root, 'web', 'index.html'), 'utf8');
  const start = html.indexOf('id="partner-preview"');
  const page = html.slice(start, html.indexOf('</section>', start));
  assert.equal((page.match(/http:\/\/pf\.kakao\.com\/_bFLmX/g) || []).length, 2);
  assert.doesNotMatch(html, /open\.kakao\.com\/o\/s7M7jxNi/);
  assert.doesNotMatch(page, /오픈프로필/);
});

test('대게 보정공장 상담 링크는 sqhPztWi, 마레 스냅 상담은 카카오 채널 1:1 채팅 링크', () => {
  const html = readFileSync(join(root, 'web', 'index.html'), 'utf8');
  const start = html.indexOf('id="partner-daegeretouch"');
  const page = html.slice(start, html.indexOf('id="partner-marketb"'));
  assert.match(page, /https:\/\/open\.kakao\.com\/o\/sqhPztWi/);
  assert.doesNotMatch(page, /sHiAqz0h/);
  const daege = html.slice(html.indexOf('id="partner-daege"'), start);
  assert.match(daege, /https:\/\/pf\.kakao\.com\/_JfxoxmX\/chat/);
  assert.doesNotMatch(daege, /open\.kakao\.com\/o\/sHiAqz0h/);
});

test('대게 보정공장: 촬영 상품 구매자 할인 항목이 없다', () => {
  const html = readFileSync(join(root, 'web', 'index.html'), 'utf8');
  const start = html.indexOf('id="partner-daegeretouch"');
  const page = html.slice(start, html.indexOf('id="partner-marketb"'));
  assert.doesNotMatch(page, /촬영 상품 구매자/);
  assert.match(page, /1장당 4,000원/);
});

test('대게 보정공장: 수정 요청 조건(한 달 이내, 3회)과 생성 불가 안내', () => {
  const html = readFileSync(join(root, 'web', 'index.html'), 'utf8');
  const start = html.indexOf('id="partner-daegeretouch"');
  const page = html.slice(start, html.indexOf('id="partner-marketb"'));
  assert.match(page, /수정 요청[\s\S]*한 달 이내[\s\S]*재수정[\s\S]*3회 이내/);
  assert.match(page, /새로 생성하는 보정은 불가/);
});

test('보정공장 이름은 "대부 보정공장"으로 표기된다', () => {
  const html = readFileSync(join(root, 'web', 'index.html'), 'utf8');
  assert.equal((html.match(/대부 보정공장/g) || []).length, 2);
  assert.doesNotMatch(html, /대게 보정공장/);
});

test('대부 보정공장: 최소 5장부터 보정 가능 안내', () => {
  const html = readFileSync(join(root, 'web', 'index.html'), 'utf8');
  const start = html.indexOf('id="partner-daegeretouch"');
  const page = html.slice(start, html.indexOf('id="partner-marketb"'));
  assert.match(page, /최소 보정[\s\S]*<b>5장<\/b>부터 가능/);
});

test('RH테일러 마곡점 제휴 페이지: 목록 끝에 추가, 가격·할인·링크 포함', () => {
  const html = readFileSync(join(root, 'web', 'index.html'), 'utf8');
  assert.match(html, /data-partner="rhtailor"/);
  assert.ok(html.indexOf('data-partner="rhtailor"') > html.indexOf('data-partner="movingposter"'));
  const start = html.indexOf('id="partner-rhtailor"');
  const page = html.slice(start, html.indexOf('</section>', start));
  for (const t of ['60만원', '70만원', '90만원', '100만원', '185만원', '15만원', '49만원', '2만원', '최대 <b>4만원</b>', '더뉴톡방제휴']) assert.ok(page.includes(t), t);
  assert.match(page, /https:\/\/pf\.kakao\.com\/_UgFtK/);
  assert.match(page, /https:\/\/www\.instagram\.com\/rh_tailor_/);
});

test('발리오소 인천점 제휴 페이지: 목록 끝, 패키지·소개코드·링크 포함', () => {
  const html = readFileSync(join(root, 'web', 'index.html'), 'utf8');
  assert.match(html, /data-partner="valioso"/);
  assert.ok(html.indexOf('data-partner="valioso"') > html.indexOf('data-partner="rhtailor"'));
  const start = html.indexOf('id="partner-valioso"');
  const page = html.slice(start, html.indexOf('</section>', start));
  for (const t of ['120만원~', '50만원', '60만원', '64만원', '20% 할인', '270620더뉴', '3만원', '태현빌딩']) assert.ok(page.includes(t), t);
  assert.match(page, /tel:0507-1354-4802/);
  assert.match(page, /https:\/\/naver\.me\/xT7uLLnE/);
  assert.match(page, /https:\/\/www\.instagram\.com\/_valioso/);
});

test('사락한복 제휴 페이지: 목록 끝, 가격·혜택·링크·포스터 포함', () => {
  const html = readFileSync(join(root, 'web', 'index.html'), 'utf8');
  assert.match(html, /data-partner="sarak"/);
  assert.ok(html.indexOf('data-partner="sarak"') > html.indexOf('data-partner="valioso"'));
  const start = html.indexOf('id="partner-sarak"');
  const page = html.slice(start, html.indexOf('</section>', start));
  for (const t of ['70만원', '80만원', '50만원', '30만원', '90만원', '10만원', '5%', '20일 전까지', '온누리상품권', '청담동 83-12']) assert.ok(page.includes(t), t);
  assert.match(page, /https:\/\/open\.kakao\.com\/o\/sMsDCoVi/);
  assert.match(page, /https:\/\/m\.sarakhanbok\.com\/product\/list\.html\?cate_no=106/);
  assert.match(page, /tel:010-3983-1872/);
  assert.ok(existsSync(join(root, 'web', 'public', 'images', 'partners', 'sarak', 'poster.jpg')));
});

test('Firebase는 CDN이 아닌 번들, 보안 규칙 파일 존재', () => {
  const html = readFileSync(join(root, 'web', 'index.html'), 'utf8');
  assert.doesNotMatch(html, /gstatic\.com\/firebasejs/);
  const cfg = readFileSync(join(root, 'web', 'src', 'config', 'firebase.js'), 'utf8');
  assert.match(cfg, /firebase\/compat\/firestore/);
  const rules = readFileSync(join(root, 'firestore.rules'), 'utf8');
  assert.match(rules, /match \/\{document=\*\*\}/);
  assert.match(rules, /allow read, write: if false/);
});

test('리뉴얼: 홈 바로가기, 제휴 필터, 그룹화된 정보 탭, 확대 허용, 뒤로가기 기록', () => {
  const html = readFileSync(join(root, 'web', 'index.html'), 'utf8');
  const main = readFileSync(join(root, 'web', 'src', 'main.js'), 'utf8');
  assert.match(html, /class="quick-grid"/);
  assert.match(html, /goSub\('parking'\)/);
  assert.match(html, /id="partnerSearch"/);
  assert.match(html, /id="partnerChips"/);
  assert.match(html, /class="group-title">예식장 이용/);
  assert.doesNotMatch(html, /maximum-scale/);
  assert.match(html, /rel="noopener noreferrer"/);
  assert.match(main, /popstate/);
  assert.match(main, /pushState/);
  assert.ok(existsSync(join(root, 'web', 'src', 'features', 'partners', 'filter.js')));
});

test('관리자 비밀번호는 salt가 있는 PBKDF2 해시로 저장 (약한 SHA-256 해시 제거)', async () => {
  const src = readFileSync(join(root, 'web', 'src', 'security', 'password.js'), 'utf8');
  assert.match(src, /ADMIN_PW_SALT/);
  assert.doesNotMatch(src, /c6153ba58146cdde/);
  const salt = src.match(/ADMIN_PW_SALT = '([0-9a-f]+)'/)[1];
  const hash = src.match(/ADMIN_PW_HASH = '([0-9a-f]+)'/)[1];
  const { pbkdf2Sync } = await import('node:crypto');
  assert.equal(pbkdf2Sync('thenew2026', Buffer.from(salt, 'hex'), 210000, 32, 'sha256').toString('hex'), hash);
});

test('정우리웨딩보정 제휴 제거', () => {
  const html = readFileSync(join(root, 'web', 'index.html'), 'utf8');
  assert.doesNotMatch(html, /jungwoori|정우리/);
});

test('한복과 혼주한복은 하나의 "한복" 카테고리로 통합', () => {
  const html = readFileSync(join(root, 'web', 'index.html'), 'utf8');
  assert.doesNotMatch(html, /<span class="(hall-badge|tag)">혼주한복<\/span>/);
  assert.match(html, /data-partner="sarak" data-seq="20"><td><b>사락한복<\/b><\/td><td><span class="hall-badge">한복<\/span>/);
});

test('모든 경로는 seq(일련번호) 기반, 예전 키워드 링크도 호환', () => {
  const html = readFileSync(join(root, 'web', 'index.html'), 'utf8');
  const main = readFileSync(join(root, 'web', 'src', 'main.js'), 'utf8');
  const rows = html.match(/data-action="partner" data-partner="[a-z0-9]+" data-seq="\d+"/g) || [];
  assert.equal(rows.length, (html.match(/data-action="partner" data-partner=/g) || []).length);
  const seqs = rows.map(r => r.match(/data-seq="(\d+)"/)[1]);
  assert.equal(new Set(seqs).size, seqs.length, 'seq는 중복 없이 고유해야 함');
  assert.match(html, /id="partner-sarak" data-seq="20"/);
  assert.match(html, /id="sub-parking" data-seq="1"/);
  assert.match(main, /resolvePartnerKey/);
  assert.match(main, /resolveSubKey/);
});

test('모든 모달(.overlay)은 바깥 클릭·Esc로 닫힌다 (OVERLAY_CLOSERS에 등록)', () => {
  const html = readFileSync(join(root, 'web', 'index.html'), 'utf8');
  const main = readFileSync(join(root, 'web', 'src', 'main.js'), 'utf8');
  const ids = [...html.matchAll(/<div class="overlay" id="([A-Za-z]+)"/g)].map((m) => m[1]);
  assert.ok(ids.includes('instaDetailOverlay'));
  ids.forEach((id) => assert.match(main, new RegExp(`\\b${id}: `), `${id}가 OVERLAY_CLOSERS에 없음`));
});

test('제휴업체: 홀리호크 스튜디오(타투 커버 메이크업, seq 21)', () => {
  const html = readFileSync(join(root, 'web', 'index.html'), 'utf8');
  assert.match(html, /data-partner="holyhawk" data-seq="21"><td><b>홀리호크 스튜디오<\/b><\/td><td><span class="hall-badge">메이크업<\/span>/);
  const page = html.slice(html.indexOf('id="partner-holyhawk"'));
  const end = page.slice(0, page.indexOf('  </section>'));
  assert.match(end, /http:\/\/pf\.kakao\.com\/_PxeHQn\/chat/);
  assert.match(end, /tel:0507-1467-4027/);
  assert.match(end, /견적 금액의 10% 할인/);
  assert.match(end, /더뉴 오픈톡방 제휴/);
});

test('제휴업체: 달리아플라워(플라워, seq 22) 제휴 할인가·링크', () => {
  const html = readFileSync(join(root, 'web', 'index.html'), 'utf8');
  assert.match(html, /data-partner="dahlia" data-seq="22"><td><b>달리아플라워<\/b><\/td><td><span class="hall-badge">플라워<\/span>/);
  const start = html.indexOf('id="partner-dahlia"');
  assert.ok(start > 0);
  const page = html.slice(start, html.indexOf('  </section>', start));
  assert.match(page, /http:\/\/pf\.kakao\.com\/_xlxhNxin\/chat/);
  assert.match(page, /https:\/\/www\.instagram\.com\/da_hlia_flower/);
  // 촬영부케: 심플 -1만, 스페셜·프리미엄 -2만
  assert.match(page, /<s>12만원<\/s> → <b>11만원<\/b>/);
  assert.match(page, /<s>15만원<\/s> → <b>13만원<\/b>/);
  assert.match(page, /<s>17만원<\/s> → <b>15만원<\/b>/);
  // 본식부케
  assert.match(page, /<s>15만원<\/s> → <b>14만원<\/b>/);
  assert.match(page, /<s>17만원<\/s> → <b>15만원<\/b>/);
  assert.match(page, /<s>19만원<\/s> → <b>17만원<\/b>/);
  // 플라워 디렉팅 정가
  ['20만원', '30만원', '42만원', '58만원'].forEach((p) => assert.match(page, new RegExp(p)));
  assert.match(page, /추가금이 발생할 수 있어요/);
});

test('제휴업체: 기억을담다(식중영상, seq 23)', () => {
  const html = readFileSync(join(root, 'web', 'index.html'), 'utf8');
  assert.match(html, /data-partner="memoryfilm" data-seq="23"><td><b>기억을담다<\/b><\/td><td><span class="hall-badge">식중영상<\/span>/);
  const page = html.slice(html.indexOf('id="partner-memoryfilm"'));
  const end = page.slice(0, page.indexOf('  </section>'));
  assert.match(end, /https:\/\/open\.kakao\.com\/o\/sr0LUtXi/);
  assert.match(end, /m\.smartstore\.naver\.com\/thank-film\/products\/13895678731/);
  assert.match(end, /88,000원/);
  assert.match(end, /60,000원/);
});

test('제휴업체 메리지포켓 제거', () => {
  const html = readFileSync(join(root, 'web', 'index.html'), 'utf8');
  assert.doesNotMatch(html, /메리지포켓|partner-invite|data-partner="invite"/);
});

test('2026-12-16 개선: 지난 날짜 일정도 달력에서 상세가 열린다', () => {
  const src = readFileSync(join(root, 'web', 'src', 'features', 'schedule', 'view.js'), 'utf8');
  const fn = src.slice(src.indexOf('export function openHallDetail'));
  assert.match(fn.slice(0, 800), /calendarMonthCache/, 'openHallDetail should fall back to the calendar month cache');
});

test('2026-12-16 개선: 팝업이 열린 채 뒤로가기를 누르면 팝업이 닫힌다', () => {
  const modal = readFileSync(join(root, 'web', 'src', 'ui', 'modal.js'), 'utf8');
  const main = readFileSync(join(root, 'web', 'src', 'main.js'), 'utf8');
  assert.match(modal, /export function handleOverlayPopstate/);
  assert.match(modal, /overlayGuard/);
  assert.match(main, /handleOverlayPopstate\(/);
  assert.doesNotMatch(main, /addEventListener\('popstate', routeFromHash\)/, 'popstate must check open popups first');
});

test('2026-12-16 개선: 짝꿍코드 상세에 복사 버튼', () => {
  const html = readFileSync(join(root, 'web', 'index.html'), 'utf8');
  const detail = html.slice(html.indexOf('id="codeDetailOverlay"'), html.indexOf('id="codeOverlay"'));
  assert.match(detail, /onclick="copyMatchingCode\(\)"/);
});

test('2026-12-16 개선: 카톡 링크 미리보기(OG)와 파비콘', () => {
  const html = readFileSync(join(root, 'web', 'index.html'), 'utf8');
  assert.match(html, /property="og:title"/);
  assert.match(html, /property="og:image" content="https:\/\/hosi153\.github\.io\/thenew-hub\/og-image\.png"/);
  assert.match(html, /rel="icon" href="\.\/favicon\.svg"/);
  assert.ok(existsSync(join(root, 'web', 'public', 'og-image.png')));
  assert.ok(existsSync(join(root, 'web', 'public', 'favicon.svg')));
});

test('2026-12-16 개선: 11px 미만 글자 없음', () => {
  const css = readFileSync(join(root, 'web', 'src', 'style.css'), 'utf8');
  const html = readFileSync(join(root, 'web', 'index.html'), 'utf8');
  const tiny = [...(css + html).matchAll(/font-size:\s*(\d+(?:\.\d+)?)px/g)].map((m) => Number(m[1])).filter((n) => n < 10.5);
  assert.deepEqual(tiny, []);
});

test('2026-12-17 2차: 첫 로딩 실패 시 기본 데이터는 화면에만 쓰고 실제 데이터로 다시 연결한다', () => {
  const sched = readFileSync(join(root, 'web', 'src', 'features', 'schedule', 'view.js'), 'utf8');
  const codes = readFileSync(join(root, 'web', 'src', 'features', 'codes', 'view.js'), 'utf8');
  const main = readFileSync(join(root, 'web', 'src', 'main.js'), 'utf8');
  assert.doesNotMatch(sched, /seedSchedules\(/);
  assert.doesNotMatch(codes, /seedMatchingCodes\(/);
  assert.match(sched, /export async function retryScheduleLiveLoad/);
  assert.match(codes, /export async function retryMatchingCodeLiveLoad/);
  assert.match(main, /scheduleLiveRetry\(\)/);
});

test('2026-12-17 2차: 본문 글꼴은 내려받지 않고, 사진은 WebP 미리보기를 쓴다', () => {
  const html = readFileSync(join(root, 'web', 'index.html'), 'utf8');
  assert.doesNotMatch(html, /family=Noto\+Sans\+KR/);
  assert.match(html, /family=Noto\+Serif\+KR:wght@700[^"]*&text=/);
  const imgs = html.match(/<img [^>]*src="\/images\/[^"]+"[^>]*>/g) || [];
  assert.ok(imgs.length >= 60);
  for(const tag of imgs){
    const m = tag.match(/srcset="(\/images\/thumb\/[^ ]+\.webp) \d+w"/);
    assert.ok(m, `missing webp thumb: ${tag.slice(0,80)}`);
    assert.ok(existsSync(join(root, 'web', 'public', m[1])), m[1]);
    assert.match(tag, / width="\d+" height="\d+"/);
  }
});

test('2026-12-17 2차: 하단 탭을 다시 누르면 상세가 아니라 목록으로 돌아간다', () => {
  const main = readFileSync(join(root, 'web', 'src', 'main.js'), 'utf8');
  const go = main.slice(main.indexOf('function go(page){'), main.indexOf('pushHash(page);', main.indexOf('function go(page){')));
  assert.match(go, /more-menu'\)\.style\.display='block'/);
  assert.match(go, /partners-menu'\)\.style\.display='block'/);
});

test('졸업 후기: 작성자 없이 홀·예식일·원문만 담고 #more/7 로 열린다', () => {
  const data = readFileSync(join(root, 'web', 'src', 'features', 'reviews', 'data.js'), 'utf8');
  const html = readFileSync(join(root, 'web', 'index.html'), 'utf8');
  const main = readFileSync(join(root, 'web', 'src', 'main.js'), 'utf8');
  const list = JSON.parse(data.slice(data.indexOf('['), data.lastIndexOf(']') + 1));
  assert.ok(list.length >= 30);
  const ids = new Set();
  for (const r of list) {
    assert.deepEqual(Object.keys(r).sort(), ['date', 'hall', 'id', 'text']);
    assert.match(r.hall, /^(제니스홀|더뉴홀|르노브홀)$/);
    assert.match(r.date, /^20(25|26)-\d\d(-\d\d)?$/);
    assert.ok(r.text.length > 50);
    assert.ok(!ids.has(r.id)); ids.add(r.id);
  }
  assert.match(html, /id="sub-reviews" data-seq="7"/);
  assert.match(html, /data-subpage="reviews" data-seq="7"/);
  assert.match(main, /subName==='reviews' && subId/);
});
