/* ============ THEME (light / dark) ============ */
(function(){
  const prefersDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
  const initial = prefersDark ? 'dark' : 'light';
  document.documentElement.setAttribute('data-theme', initial);
  syncThemeIcon(initial);
})();
function toggleTheme(){
  const cur = document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light';
  const next = cur === 'dark' ? 'light' : 'dark';
  document.documentElement.setAttribute('data-theme', next);
  syncThemeIcon(next);
}
function syncThemeIcon(theme){
  const sun = document.getElementById('themeIconSun');
  const moon = document.getElementById('themeIconMoon');
  if(!sun || !moon) return;
  sun.style.display = theme === 'dark' ? 'block' : 'none';
  moon.style.display = theme === 'dark' ? 'none' : 'block';
}

/* ============ FIREBASE ============ */
import { db } from './config/firebase.js';
import { matchingCodeState } from './features/codes/state.js';
import {
  closeCodeDetail,
  closeCodeModal,
  copyMatchingCode,
  handleCodeSearchInput,
  initializeMatchingCodes,
  retryMatchingCodeLiveLoad,
  loadMoreCodes,
  openCodeDetail,
  openCodeModal,
  renderCodeChips,
  renderCodes,
  requestDeleteCode,
  requestEditCode,
  retryLoadCodes,
  setCodeFilter,
} from './features/codes/view.js';
import { resetScheduleCalendarCache, scheduleState } from './features/schedule/state.js';
import {
  calSelectDate,
  calShiftMonth,
  closeHallDetail,
  closeHallModal,
  handleHallSearchInput,
  initializeSchedules,
  retryScheduleLiveLoad,
  loadMoreHalls,
  openHallDetail,
  openHallModal,
  renderCalendar,
  renderHallChips,
  renderHalls,
  renderHomeWeek,
  requestDeleteHall,
  requestEditHall,
  retryLoadHalls,
  setHallFilter,
  setHallView,
  setShowPast,
} from './features/schedule/view.js';
document.querySelectorAll('a[target="_blank"]').forEach(link=>{ link.rel = 'noopener noreferrer'; });

/* Safety net: iOS Safari sometimes restores the page (from bfcache, app-switcher
   suspend/resume, etc.) without properly re-painting list content, leaving stale
   "불러오는 중..." placeholders even though data is already loaded in memory.
   Re-render (cheap, no network call) whenever the page becomes visible again. */
function forceRerenderIfReady(){
  if(scheduleState.items.length || matchingCodeState.items.length){
    try{
      renderHallChips(); renderCodeChips();
      const hallsPageActive = document.getElementById('page-halls').classList.contains('active');
      if(hallsPageActive && scheduleState.view==='calendar') renderCalendar();
      else renderHalls();
      renderCodes(); renderChecklistList(); renderInstaList(); renderTrials();
    }catch(e){ console.error('forceRerenderIfReady failed:', e); }
  }
}
document.addEventListener('visibilitychange', ()=>{ if(document.visibilityState==='visible') forceRerenderIfReady(); });
window.addEventListener('pageshow', forceRerenderIfReady);

/* ---------- Infinite scroll trigger ---------- */
let _scrollTicking = false;
window.addEventListener('scroll', ()=>{
  if(_scrollTicking) return;
  _scrollTicking = true;
  requestAnimationFrame(()=>{
    _scrollTicking = false;
    const nearBottom = (window.innerHeight + window.scrollY) >= (document.body.offsetHeight - 500);
    if(!nearBottom) return;
    const activePage = document.querySelector('.page.active');
    if(!activePage) return;
    if(activePage.id==='page-halls' && scheduleState.view==='list') loadMoreHalls();
    else if(activePage.id==='page-codes') loadMoreCodes();
  });
});
window.addEventListener('focus', forceRerenderIfReady);
setTimeout(()=>{
  const retryHtml = `<div class="empty">불러오는 데 시간이 오래 걸리고 있어요.<br><button type="button" class="btn btn-outline" style="margin-top:10px;" onclick="location.reload()">다시 시도</button></div>`;
  ['hallList','codeList','checklistList'].forEach(id=>{
    const el = document.getElementById(id);
    if(el && el.innerHTML.includes('불러오는 중')) el.innerHTML = retryHtml;
  });
}, 25000);


/* ============ SEED DATA (migrated from Notion) ============ */
const SEED_HALLS = [
["2608갭갭","제니스홀","2026-08-29T10:50",""],
["2608쑹","제니스홀","2026-08-29T16:10",""],
["260830태롱","제니스홀","2026-08-30T14:50",""],
["2609지구","제니스홀","2026-09-12T13:30",""],
["2609지현","제니스홀","2026-09-19T13:30",""],
["2609팡팡","제니스홀","2026-09-19T18:50",""],
["2610예시니","제니스홀","2026-10-03T14:50",""],
["2610천사","제니스홀","2026-10-04T10:50",""],
["2610슥","제니스홀","2026-10-04T14:50",""],
["2610ㅇr따i","제니스홀","2026-10-10T13:30",""],
["261017명요","제니스홀","2026-10-17T12:10",""],
["2610스티찌","제니스홀","2026-10-17T13:30","원본 표기 1:30 (오후로 가정)"],
["2610도화","제니스홀","2026-10-17T17:30",""],
["2610미니","제니스홀","2026-10-24T14:50",""],
["2610키티","제니스홀","2026-10-25T12:00","시간 미정 (점심)"],
["261031쏭이","제니스홀","2026-10-31T12:10",""],
["2611참치","제니스홀","2026-11-14T10:50",""],
["2611초코","제니스홀","2026-11-21T13:30",""],
["2611옐","제니스홀","2026-11-22T10:50",""],
["2612영영","제니스홀","2026-12-12T12:10",""],
["2701이랑","제니스홀","2027-01-16T13:30",""],
["2701쪼꼬","제니스홀","2027-01-23T12:10",""],
["2701밍귤","제니스홀","2027-01-30T12:10",""],
["2701물범","제니스홀","2027-01-30T17:30",""],
["2702또미","제니스홀","2027-02-27T10:50",""],
["2702구름","제니스홀","2027-02-27T16:10",""],
["2702챱츄","제니스홀","2027-02-27T18:50",""],
["2702왕밤빵","제니스홀","2027-02-28T10:50",""],
["2703베르데","제니스홀","2027-03-06T14:50",""],
["2703채니","제니스홀","2027-03-27T14:50",""],
["2704지엠","제니스홀","2027-04-10T12:10",""],
["2704해옹이","제니스홀","2027-04-10T14:50",""],
["2705밍밍","제니스홀","2027-05-23T10:50",""],
["2705쪼꼬","제니스홀","2027-05-23T13:30",""],
["2708랭이","제니스홀","2027-08-07T14:40",""],
["2710딩딩","제니스홀","2027-10-30T14:40",""],
["2609하제로","더뉴홀","2026-09-05T13:40",""],
["2610릴라","더뉴홀","2026-10-31T12:20",""],
["2611찐찐","더뉴홀","2026-11-15T13:40",""],
["2612진돌","더뉴홀","2026-12-06T15:00",""],
["2705슈꾸림붕어빵","더뉴홀","2027-05-29T11:00",""],
["2609불냉면","르노브홀","2026-09-19T12:30",""],
["2609전찡","르노브홀","2026-09-19T13:50",""],
["2610무무링","르노브홀","2026-10-17T12:00","시간 미정 (점심)"],
["2610해삐","르노브홀","2026-10-17T11:10",""],
["2610우왕","르노브홀","2026-10-31T11:10",""],
["2610졔스","르노브홀","2026-10-31T13:50",""],
["2611뚜징","르노브홀","2026-11-14T12:30",""],
["2611뀽뀽","르노브홀","","날짜/시간 미정"],
["2612뉴짜","르노브홀","2026-12-05T12:30",""],
["2612효콩","르노브홀","2026-12-05T15:10",""],
["2612무무","르노브홀","2026-12-05T16:30",""],
["2612얼음공주","르노브홀","2026-12-26T13:50",""],
["2701쨘쨘","르노브홀","2027-01-16T12:30",""],
["2701뚜뚜","르노브홀","2027-01-23T13:50",""],
["2701뽀랭이","르노브홀","2027-01-23T16:30",""],
["2701파랑","르노브홀","2027-01-24T11:10",""],
["2702뉴뉴","르노브홀","","날짜/시간 미정"],
["2702별.","르노브홀","2027-02-14T12:30",""],
["2702영구","르노브홀","2027-02-20T17:50",""],
["2702모찌","르노브홀","2027-02-27T17:50",""],
["2704크롱","르노브홀","","날짜/시간 미정"],
["2704조쩡","르노브홀","2027-04-04T12:30",""],
["2704당근","르노브홀","2027-04-25T11:10",""],
["2705늘늘","르노브홀","2027-05-15T11:10",""],
["2705짠뉴","르노브홀","2027-05-16T11:10",""],
["2706뉴택","르노브홀","","날짜/시간 미정"],
["2706가리링","르노브홀","2027-06-12T17:50",""],
["2707히히히","르노브홀","2027-07-17T15:00",""]
].map((r,i)=>({id:'seed_h_'+i, code:r[0], hall:r[1], datetime:r[2], memo:r[3]}));

const SEED_CODES = [
["모먼트무브","2703 하루","270306 박주영","스냅"],
["딜라이트메리지(축의대)","2608갭갭","2608291050","축의대"],
["르랑필름","2608갭갭","260829이정현","DVD"],
["르랑필름","쿨쿨","260919 백은선","DVD"],
["딥다운그린","2704크롱","270409김연희","스냅"],
["베넷스튜디오","2612 듀공","261205 김하림","스냅"],
["르랑필름","2705동글","20270523최예지","DVD"],
["스칼라랩(scalalab)","조쩡","20270404조정원","스냅"],
["하이라이트필름","2702 찜","유현진 9615","DVD"],
["르랑필름","전찡","260919 전혜진","DVD"],
["더플레이버스냅","조쩡","20261019조정원","스냅"],
["잉필름","2610졔스","261031임지혜","DVD"],
["코지레코드","2610 미니","261024이미연","DVD"],
["필름미뇽","2701 밍귤","270130 김민희","DVD"],
["베넷스튜디오","2612 듀공","261205 김하림","DVD"],
["하이라이트 필름","2611 초코","연이슬 3995","DVD"],
["스냅스타","조쩡","20270404조정원","DVD"],
["니어메리지(축의대)","2610뇨뇨","HYN10241220","축의대"],
["르사브웨딩","2610 밈밈","261031 김성민","스냅"],
["미엘라메멘토","2701이랑","270116김아린","스냅"],
["베라모멘토","2610 미니","261024이미연","스냅"],
["메리쥬빌레(축의대)","2611뀽뀽","PHL261108","축의대"],
["하이라이트","2611 참치","이정원<0486>","DVD"],
["르랑필름","2701이랑","270116김아린","DVD"],
["김세웅포토그라피","2701 밍귤","270130 김민희","스냅"],
["모먼트무브","2703 하루","270306 박주영","DVD"],
["아키스냅","2608갭갭","260829ㅇㅈㅎ","스냅"],
["르랑필름","가리링","270612김가현","DVD"],
["르랑필름","2610 밈밈","261031 김성민","DVD"],
["테레즈필름","2609지구","20260912 최지수","DVD"],
["모먼트무브","쪼꼬","270523 정현아","DVD"],
["서사포토그라피","2610 도화","도화(261017)","스냅"],
["모먼트무브","쪼꼬","270523 정현아","스냅"],
["필름나무","26.12/핫걸","261212김은지","DVD"],
["공방301","끼띠","10945","예물"],
["코지레코드","2605 만두","260531 김민형","DVD"],
["지아필름","260830 태롱","260830 김태연","스냅"],
["우리옷 진솔한복","2605 만두","김민형0531","한복"],
["백작바이피렌체","조쩡","조정원8632","예물"],
["미엘라메멘토","2702 또미","270227 이아름","스냅"],
["르랑필름","2702 또미","270227 이아름","DVD"],
["종로 제이버튼주얼리","2610 무무링","김유진 8085","예물"],
["니어메리지","조쩡","JJW2704041230","축의대"],
["베라모멘토","가리링","270612김가현","스냅"],
["메이븐스냅(아이폰스냅)","2701 밍귤","270130김민희/1명만 가능","스냅"],
["메리쥬빌레","2612 무무","CSM261205","축의대"],
["스냅스타","2612 무무","261205 추샘물","스냅"],
["스냅스타","2612 무무","261205 추샘물","DVD"],
["베라모멘토","2706꾸루","270619배홍영","DVD"],
["서사포토그라피","2706꾸루","배홍영270619","스냅"],
["스냅온아","2704 토끼","270424 허명진","DVD"],
["메리쥬빌레","2701 이랑","KAL270116","축의대"],
["제이엔필름","2611 니니즈","20261121 안초롱","DVD"],
["르랑필름","2704 해옹이","270410 천혜원","DVD"],
["르랑필름","2701 파랑 / 르노브홀","270124 이예슬","DVD"],
["르랑필름","2701 냐옹 / 더뉴홀","270116 박세연","DVD"],
["미엘라메멘토","2701 파랑 / 르노브홀","270124 이예슬","스냅"],
["그라피모먼","밀크티","270213 최소라","스냅"],
["모먼트 무브","밀크티","270213 최소라","DVD"],
["르랑필름","2609 불냉면 /르노브홀","260919 김서영","DVD"],
["딜라이트메리지","오픈카톡 문의","2705231050","축의대"],
["르랑필름","2612 젤킬지/ 더뉴홀","261206 강은지","DVD"],
["화이트포레","2704 아주/제니스홀","270411레나","스냅"],
["드뉴웨딩(스냅스타)","모모","270926 남송미","DVD"],
["무제","2710 딩딩/제니스홀","권민영271030 9475","DVD"],
["김세웅포토그라피","2707 히히히","270717 박세현","스냅"],
["메리쥬빌레","모모","NSM270926","축의대"],
["드뉴웨딩","2708 찐빵","270828 백진아","DVD"],
["메리메이트","2705/뽀또신부/더뉴홀","2705151220","축의대"],
["모먼트무브","2705/뽀또신부/더뉴홀","270515 함준호","DVD"],
["엘로디스냅(아이폰스냅)","딩딩","271030 권민영","스냅"],
["탐클로이","2708 찐빵 / 제니스홀","270828 백진아","스냅"],
["레코드디데이","솔츄","260905 양솔아","스냅"]
].map((r,i)=>({id:'seed_c_'+i, vendor:r[0], sharer:r[1], code:r[2], category:r[3]}));

/* ============ STATE ============ */
let isUsingSeedFallback = false;

/* ============ HASH HELPER ============ */
import { writeWithFallback, deleteWithFallback, mergeWithFallback, readWithFallback, withTimeout } from './data/firestore-rest.js';

import { createPasswordFields } from './security/password.js';
import { initPartnerFilter } from './features/partners/filter.js';

/* ============ GENERIC PASSWORD PROMPT (Promise-based) ============ */
import { showOverlay, hideOverlay, cancelPwPrompt, submitPwPrompt, verify, handleOverlayPopstate } from './ui/modal.js';

initPartnerFilter();

/* ============ INIT ============ */
async function init(){
  // Defensive reset up front: some mobile browsers restore a previously-typed
  // search value on reload, which would incorrectly trigger a full-data load
  // (or silently filter the list down to nothing) before we even start fetching.
  const hs0 = document.getElementById('hallSearch'); if(hs0) hs0.value = '';
  const cs0 = document.getElementById('codeSearch'); if(cs0) cs0.value = '';

  const [scheduleInitResult, codesInitResult] = await Promise.all([
    // ---- Halls: seed if empty, otherwise load page 1 (upcoming) + undated items ----
    initializeSchedules(SEED_HALLS),
    // ---- Codes: seed if empty, otherwise load page 1 ----
    initializeMatchingCodes(SEED_CODES),
    // ---- Checklist: small collection, simple one-time load (no pagination needed) ----
    initializeChecklists(),
    // ---- Insta shares: small collection, seeded with launch data ----
    initializeInstaShares(),
    // ---- 체험단: 작은 모음, 한 번에 불러옴 ----
    initializeTrials(),
  ]);
  if(scheduleInitResult.usingSeedFallback) isUsingSeedFallback = true;
  if(codesInitResult.usingSeedFallback) isUsingSeedFallback = true;

  try{
    renderHallChips();
    renderCodeChips();
    renderHalls();
    renderCodes();
    renderChecklistList();
    renderInstaList();
    renderTrials();
    if(document.getElementById('page-halls').classList.contains('active') && scheduleState.view==='calendar') renderCalendar();
    if(isUsingSeedFallback){
      toast('실시간 데이터 연결이 늦어 기본 데이터를 먼저 보여드려요. 다시 연결하는 중이에요.', 6000);
      scheduleLiveRetry();
    }
    if(pendingChecklistDeepLinkId){
      const targetId = pendingChecklistDeepLinkId;
      pendingChecklistDeepLinkId = null;
      openChecklistDetail(targetId);
    }
  }catch(e){
    console.error('render failed:', e);
    const retryHtml = `<div class="empty">불러오는 중 문제가 생겼어요.<br><button type="button" class="btn btn-outline" style="margin-top:10px;" onclick="location.reload()">다시 시도</button></div>`;
    ['hallList','codeList','checklistList'].forEach(id=>{
      const el = document.getElementById(id);
      if(el && el.innerHTML.includes('불러오는 중')) el.innerHTML = retryHtml;
    });
  }
}


import { toast } from './ui/toast.js';

/* 첫 로딩이 늦거나 실패해 기본 데이터를 보여주는 중이면, 5초·15초·30초·60초 뒤에
   실제 데이터를 다시 불러오고 성공하면 화면을 실제 데이터로 바꾼다. */
const LIVE_RETRY_DELAYS = [5000, 15000, 30000, 60000];
function scheduleLiveRetry(attempt=0){
  if(attempt>=LIVE_RETRY_DELAYS.length) return;
  setTimeout(async()=>{
    const [hallsOk, codesOk] = await Promise.all([retryScheduleLiveLoad(), retryMatchingCodeLiveLoad()]);
    try{
      renderHalls();
      renderCodes();
      if(document.getElementById('page-halls').classList.contains('active') && scheduleState.view==='calendar') renderCalendar();
    }catch(error){ console.error('render after live retry failed:', error); }
    if(hallsOk && codesOk){
      isUsingSeedFallback = false;
      toast('실시간 데이터에 연결됐어요.', 2500);
    }else{
      scheduleLiveRetry(attempt+1);
    }
  }, LIVE_RETRY_DELAYS[attempt]);
}

/* ============ NAV ============ */
/* 같은 위치면 기록을 쌓지 않고, 다르면 pushState로 뒤로가기가 가능하게 한다 */
function pushHash(h){
  if(!history.pushState) return;
  if(location.hash === '#'+h) return;
  history.pushState(null, '', '#'+h);
}
function go(page){
  document.querySelectorAll('.page').forEach(p=>p.classList.remove('active'));
  document.getElementById('page-'+page).classList.add('active');
  document.querySelectorAll('nav.bottom button').forEach(b=>{
    b.classList.remove('active');
    b.removeAttribute('aria-current');
  });
  const navBtn = document.querySelector(`nav.bottom button[data-page="${page}"]`);
  if(navBtn){ navBtn.classList.add('active'); navBtn.setAttribute('aria-current','page'); }
  document.getElementById('fab').style.display = (page==='halls'||page==='codes') ? 'flex' : 'none';
  // 하단 탭을 다시 누르면 상세 화면이 아니라 그 탭의 첫 목록으로 돌아간다
  if(page==='more'){
    document.getElementById('more-menu').style.display='block';
    document.querySelectorAll('#page-more .subpage').forEach(s=>s.classList.remove('active'));
  }else if(page==='partners'){
    document.getElementById('partners-menu').style.display='block';
    document.querySelectorAll('#page-partners .subpage').forEach(s=>s.classList.remove('active'));
  }
  window.scrollTo(0,0);
  pushHash(page);

  // iOS Safari sometimes fails to paint list content that was set via innerHTML
  // while its container was hidden (display:none). Re-rendering at the exact
  // moment the tab becomes visible (like the calendar view already does)
  // guarantees a fresh paint instead of relying on a stale one.
  if(scheduleState.items.length || matchingCodeState.items.length){
    if(page==='home') renderHomeWeek();
    else if(page==='halls') (scheduleState.view==='calendar' ? renderCalendar() : renderHalls());
    else if(page==='codes') renderCodes();
  }
  if(page==='trials') renderTrials();
}
document.getElementById('fab').style.display='none';

/* ============ DEEP LINK ROUTING (for Kakao chatbot commands) ============
   Opening the shared link with a #hash jumps straight to that tab, and
   optionally a sub-target after a slash:
   #home  #halls  #codes  #partners  #trials  #more
   #trials (= #체험단, ?tab=체험단, ?tab=trials) — 체험단 모음
   #partners/<seq>               — jumps straight to that partner's detail (예: #partners/20)
   #more/hallinfo  #more/terms  #more/bouquet  #more/parking
   #more/<seq>  (1 주차, 2 홀 기본정보, 3 용어, 4 부케, 5 체크리스트, 6 인스타, 7 졸업 후기)
   #more/7/<후기번호> — 졸업 후기 한 건
   #more/5/<entryId>    — also opens that one entry's detail view
                                   (once its data has loaded; prompts for a
                                   password first if the entry is private) */
let pendingChecklistDeepLinkId = null;
/* 모든 경로는 일련번호(seq)를 쓴다: #partners/21, #more/1 ...
   번호는 HTML의 data-seq에 고정되어 있고, 업체를 지워도 다른 번호가 밀리지 않는다.
   (이미 공유된 #partners/sarak 같은 예전 키워드 링크도 계속 동작한다.) */
function resolvePartnerKey(key){
  if(/^\d+$/.test(key)){
    const el = document.querySelector(`#page-partners .subpage[data-seq="${key}"]`);
    return el ? el.id.replace(/^partner-/, '') : key;
  }
  return key;
}
function resolveSubKey(key){
  if(/^\d+$/.test(key)){
    const el = document.querySelector(`#page-more .subpage[data-seq="${key}"]`);
    return el ? el.id.replace(/^sub-/, '') : null;
  }
  return document.getElementById('sub-'+key) ? key : null;
}
function seqOf(selector){ const el = document.querySelector(selector); return (el && el.dataset.seq) || null; }
/* 체험단 바로가기: #체험단 또는 ?tab=체험단 / ?tab=trials 로 들어와도 #trials 로 연다 */
const PAGE_ALIASES = { '체험단':'trials', 'trial':'trials' };
function normalizeEntryLink(){
  try{
    const params = new URLSearchParams(location.search);
    const tab = params.get('tab');
    if(tab && !location.hash){
      const page = PAGE_ALIASES[tab] || tab;
      params.delete('tab');
      const rest = params.toString();
      history.replaceState(null, '', location.pathname + (rest ? '?'+rest : '') + '#' + page);
    }
    let hash = (location.hash || '').replace('#','');
    try{ hash = decodeURIComponent(hash); }catch(e){ /* keep as is */ }
    const [head, ...tail] = hash.split('/');
    if(PAGE_ALIASES[head]) history.replaceState(null, '', location.pathname + location.search + '#' + [PAGE_ALIASES[head], ...tail].join('/'));
  }catch(e){ console.warn('entry link normalize failed:', e); }
}
normalizeEntryLink();
function routeFromHash(){
  const valid = ['home','halls','codes','partners','trials','more'];
  const raw = (location.hash || '').replace('#','');
  const [page, sub, subId] = raw.split('/');
  if(!valid.includes(page)) return;
  go(page);
  if(page==='partners'){
    if(sub) setTimeout(()=>openPartner(resolvePartnerKey(decodeURIComponent(sub))), 0);
    else closePartner();
    return;
  }
  if(page==='more'){
    const subName = sub ? resolveSubKey(sub) : null;
    if(subName){
      setTimeout(()=>openSub(subName), 0);
      if(subName==='checklist' && subId) pendingChecklistDeepLinkId = decodeURIComponent(subId);
      if(subName==='reviews' && subId) setTimeout(()=>showReviewDetail(decodeURIComponent(subId)), 0);
    }else closeSub();
  }
}
routeFromHash();
/* 뒤로가기/앞으로가기: 탭·상세 화면 이동이 브라우저 기록에 쌓이므로 그대로 따라간다 */
/* 팝업이 열려 있으면 뒤로가기는 화면 이동 대신 팝업을 닫는다 (ui/modal.js 참고) */
window.addEventListener('popstate', ()=>{
  if(handleOverlayPopstate(overlay=>closeOverlayFromKeyboard(overlay))) return;
  normalizeEntryLink();
  routeFromHash();
});
function goSub(name){ go('more'); openSub(name); }
window.goSub = goSub;

function openPartner(name){
  const target = document.getElementById('partner-'+name);
  if(!target) return;
  document.getElementById('partners-menu').style.display='none';
  document.querySelectorAll('#page-partners .subpage').forEach(s=>s.classList.remove('active'));
  target.classList.add('active');
  if(name==='daege') renderMareeCalendar(target);
  ensurePartnerLinkButton(target, name);
  pushHash('partners/'+(seqOf('#partner-'+name)||name));
  window.scrollTo(0,0);
}
/* Every partner detail page — present and future — automatically gets a
   "링크 복사" button, injected once right after its back-link, instead of
   having to hand-add it to each partner's HTML block individually. */
function ensurePartnerLinkButton(subpageEl, partnerId){
  const heading = subpageEl.querySelector('h3');
  if(!heading) return;
  let btn = heading.querySelector('.partner-link-btn');
  if(!btn){
    btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'partner-link-btn';
    btn.setAttribute('aria-label', '이 제휴업체 링크 복사');
    btn.textContent = '🔗';
    heading.appendChild(btn);
  }
  btn.onclick = (e) => { e.stopPropagation(); copyPartnerLink(partnerId); };
}
async function copyPartnerLink(partnerId){
  const url = `${location.origin}${location.pathname}#partners/${encodeURIComponent(seqOf('#partner-'+partnerId)||partnerId)}`;
  try{
    await navigator.clipboard.writeText(url);
  }catch(e){
    const ta = document.createElement('textarea');
    ta.value = url; ta.style.position='fixed'; ta.style.opacity='0';
    document.body.appendChild(ta); ta.select();
    try{ document.execCommand('copy'); }catch(e2){}
    document.body.removeChild(ta);
  }
  toast('링크가 복사되었어요');
}
function closePartner(){
  document.getElementById('partners-menu').style.display='block';
  if(location.hash.startsWith('#partners/')) history.replaceState(null,'','#partners');
  document.querySelectorAll('#page-partners .subpage').forEach(s=>s.classList.remove('active'));
}

function openSub(name){
  document.getElementById('more-menu').style.display='none';
  document.querySelectorAll('.subpage').forEach(s=>s.classList.remove('active'));
  document.getElementById('sub-'+name).classList.add('active');
  pushHash('more/'+(seqOf('#sub-'+name)||name));
  if(name==='reviews'){ hideReviewDetail(); renderReviewList(); }
  if(name==='maree') renderMareeCalendar(document.getElementById('sub-maree'));
  window.scrollTo(0,0);
}
function closeSub(){
  document.getElementById('more-menu').style.display='block';
  if(location.hash.startsWith('#more/')) history.replaceState(null,'','#more');
  document.querySelectorAll('.subpage').forEach(s=>s.classList.remove('active'));
}

function openAddModal(){
  const activePage = document.querySelector('.page.active').id;
  if(activePage==='page-halls') openHallModal();
  else if(activePage==='page-codes') openCodeModal();
}

import { checklistState } from './features/checklist/state.js';
import {
  ckImportShootInfo,
  ckToggleSkip,
  closeChecklistDetail,
  closeChecklistFormModal,
  copyChecklist,
  copyChecklistLink,
  initializeChecklists,
  loadMyChecklist,
  openChecklistDetail,
  openChecklistEntry,
  renderChecklistList,
  requestDeleteChecklist,
  requestEditChecklist,
} from './features/checklist/view.js';

import { renderReviewList, showReviewDetail, hideReviewDetail } from './features/reviews/view.js';
import { renderMareeCalendar, mareeShiftMonth } from './features/maree/view.js';

import {
  closeInstaDetail,
  closeInstaFormModal,
  initializeInstaShares,
  openInstaDetail,
  openInstaEntry,
  renderInstaList,
  requestDeleteInsta,
  requestEditInsta,
} from './features/insta/view.js';

import {
  closeTrialDetail,
  closeTrialForm,
  initializeTrials,
  openTrialDetail,
  openTrialForm,
  renderTrials,
  requestDeleteTrial,
} from './features/trials/view.js';

function escapeHtml(str){
  const div = document.createElement('div');
  div.textContent = str || '';
  return div.innerHTML;
}
function escapeAttr(value){
  return String(value ?? '').replace(/[&<>"']/g, ch=>({
    '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'
  })[ch]);
}

function runDataAction(target){
  const action = target.dataset.action;
  if(action==='hall-detail') openHallDetail(target.dataset.id);
  else if(action==='code-detail') openCodeDetail(target.dataset.id);
  else if(action==='checklist-detail') openChecklistDetail(target.dataset.id);
  else if(action==='insta-detail') openInstaDetail(target.dataset.id);
  else if(action==='trial-detail') openTrialDetail(target.dataset.id);
  else if(action==='calendar-date') calSelectDate(target.dataset.date);
  else if(action==='partner') openPartner(target.dataset.partner);
  else if(action==='subpage') openSub(target.dataset.subpage);
  else if(action==='review-filter') renderReviewList(target.dataset.hall);
  else if(action==='review-detail'){ if(showReviewDetail(target.dataset.id)){ pushHash('more/7/'+target.dataset.id); window.scrollTo(0,0); } }
  else if(action==='maree-month') mareeShiftMonth(target, Number(target.dataset.diff));
  else if(action==='review-back'){ hideReviewDetail(); pushHash('more/7'); window.scrollTo(0,0); }
  else if(action==='bouquet-zoom') openBouquetLightbox(target.src, target.alt);
}

/* Tapping any bouquet thumbnail opens it full-size in a simple lightbox,
   reusing the same show/hideOverlay helpers every other modal in the app
   uses (focus trap, aria-hidden, click-outside-to-close all come for free). */
function openBouquetLightbox(src, alt){
  const img = document.getElementById('bqLightboxImg');
  img.src = src;
  img.alt = alt || '부케 확대 이미지';
  showOverlay('bqLightboxOverlay');
}
function closeBouquetLightbox(){
  hideOverlay('bqLightboxOverlay');
}
document.addEventListener('click', e=>{
  const target = e.target.closest('[data-action]');
  if(target) runDataAction(target);
});
document.addEventListener('keydown', e=>{
  if(e.key!=='Enter' && e.key!==' ') return;
  const target = e.target.closest('[data-action]');
  if(!target) return;
  e.preventDefault();
  runDataAction(target);
});

/* ============ CLICK OUTSIDE / ESC TO CLOSE ============
   모달을 닫는 방법을 한 곳에서 관리한다. 새 모달을 추가하면 여기에 한 줄만 추가하면
   바깥 클릭과 Esc가 모두 동작한다 (인스타 모달이 빠져 있던 버그의 재발 방지). */
const OVERLAY_CLOSERS = {
  hallOverlay: closeHallModal,
  codeOverlay: closeCodeModal,
  hallDetailOverlay: closeHallDetail,
  codeDetailOverlay: closeCodeDetail,
  pwOverlay: cancelPwPrompt,
  checklistDetailOverlay: closeChecklistDetail,
  checklistFormOverlay: closeChecklistFormModal,
  instaDetailOverlay: closeInstaDetail,
  instaFormOverlay: closeInstaFormModal,
  trialDetailOverlay: closeTrialDetail,
  trialFormOverlay: closeTrialForm,
  bqLightboxOverlay: closeBouquetLightbox,
};
document.querySelectorAll('.overlay').forEach(ov=>{
  ov.addEventListener('click', (e)=>{
    if(e.target !== ov) return; // only when the backdrop itself was clicked, not the modal content
    const close = OVERLAY_CLOSERS[ov.id];
    if(close) close();
  });
});
function closeOverlayFromKeyboard(overlay){
  const close = OVERLAY_CLOSERS[overlay.id];
  if(close) close();
}
document.addEventListener('keydown', e=>{
  const pwOverlay = document.getElementById('pwOverlay');
  const overlays = Array.from(document.querySelectorAll('.overlay.show'));
  const overlay = pwOverlay.classList.contains('show') ? pwOverlay : overlays[overlays.length-1];
  if(!overlay) return;
  if(e.key==='Escape'){
    e.preventDefault();
    closeOverlayFromKeyboard(overlay);
    return;
  }
  if(e.key!=='Tab') return;
  const focusable = Array.from(overlay.querySelectorAll('button, input, select, textarea, [tabindex]:not([tabindex="-1"])'))
    .filter(el=>!el.disabled && el.getClientRects().length>0);
  if(!focusable.length) return;
  const first = focusable[0], last = focusable[focusable.length-1];
  if(e.shiftKey && document.activeElement===first){ e.preventDefault(); last.focus(); }
  else if(!e.shiftKey && document.activeElement===last){ e.preventDefault(); first.focus(); }
});

/* ============ SCROLL-REACTIVE GLASS NAV / HEADER ============ */
(function(){
  const header = document.querySelector('header.top');
  const navEl = document.querySelector('nav.bottom');
  const fab = document.getElementById('fab');
  let lastY = window.scrollY;
  let ticking = false;
  let idleTimer = null;

  function expand(){
    navEl.classList.remove('nav-compact');
    fab.classList.remove('nav-compact-shift');
  }
  function compact(){
    navEl.classList.add('nav-compact');
    fab.classList.add('nav-compact-shift');
  }

  function onScroll(){
    const y = window.scrollY;
    header.classList.toggle('scrolled', y > 24);

    if(y < 40){
      expand();
    } else if(y > lastY + 4){
      compact();          // scrolling down -> shrink to a compact pill
    } else if(y < lastY - 4){
      expand();            // scrolling up -> restore full bar
    }
    lastY = y;

    clearTimeout(idleTimer);
    idleTimer = setTimeout(expand, 900); // settle back to full size when scrolling stops
    ticking = false;
  }

  window.addEventListener('scroll', ()=>{
    if(!ticking){ requestAnimationFrame(onScroll); ticking = true; }
  }, {passive:true});
})();

/* ---- Stage 2 (Vite build): expose functions referenced by inline HTML ---- */
/* on* attribute handlers (onclick="go(...)" etc) so existing markup keeps working unchanged. */
window.calShiftMonth = calShiftMonth;
window.cancelPwPrompt = cancelPwPrompt;
window.ckImportShootInfo = ckImportShootInfo;
window.ckToggleSkip = ckToggleSkip;
window.closeBouquetLightbox = closeBouquetLightbox;
window.closeChecklistDetail = closeChecklistDetail;
window.closeChecklistFormModal = closeChecklistFormModal;
window.closeCodeDetail = closeCodeDetail;
window.closeCodeModal = closeCodeModal;
window.closeHallDetail = closeHallDetail;
window.closeHallModal = closeHallModal;
window.closePartner = closePartner;
window.closeSub = closeSub;
window.copyChecklist = copyChecklist;
window.copyMatchingCode = copyMatchingCode;
window.copyChecklistLink = copyChecklistLink;
window.go = go;
window.handleCodeSearchInput = handleCodeSearchInput;
window.handleHallSearchInput = handleHallSearchInput;
window.loadMyChecklist = loadMyChecklist;
window.openAddModal = openAddModal;
window.openChecklistEntry = openChecklistEntry;
window.closeInstaDetail = closeInstaDetail;
window.closeInstaFormModal = closeInstaFormModal;
window.openInstaEntry = openInstaEntry;
window.requestDeleteInsta = requestDeleteInsta;
window.requestEditInsta = requestEditInsta;
window.openTrialForm = openTrialForm;
window.closeTrialForm = closeTrialForm;
window.closeTrialDetail = closeTrialDetail;
window.requestDeleteTrial = requestDeleteTrial;
window.renderCodes = renderCodes;
window.renderHalls = renderHalls;
window.requestDeleteChecklist = requestDeleteChecklist;
window.requestDeleteCode = requestDeleteCode;
window.requestDeleteHall = requestDeleteHall;
window.requestEditChecklist = requestEditChecklist;
window.requestEditCode = requestEditCode;
window.requestEditHall = requestEditHall;
window.retryLoadCodes = retryLoadCodes;
window.retryLoadHalls = retryLoadHalls;
window.setCodeFilter = setCodeFilter;
window.setHallFilter = setHallFilter;
window.setHallView = setHallView;
window.setShowPast = setShowPast;
window.submitPwPrompt = submitPwPrompt;
window.toggleTheme = toggleTheme;

// Start only after this module has initialized every feature binding and state.
init();
