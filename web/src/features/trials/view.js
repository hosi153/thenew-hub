import { withTimeout } from '../../data/firestore-rest.js';
import { hideOverlay, showOverlay, verify } from '../../ui/modal.js';
import { toast } from '../../ui/toast.js';
import { deleteTrial, loadAllTrials, saveTrial, createTrialId } from './api.js';
import { SEED_TRIALS, TRIAL_CATEGORIES, isSafeLink, isTrialOpen, sortTrials, todayIso, trialIdFromLink } from './data.js';
import { replaceTrialItems, trialState } from './state.js';

function escapeHtml(value){
  const div = document.createElement('div');
  div.textContent = value || '';
  return div.innerHTML;
}
function escapeAttr(value){
  return String(value ?? '').replace(/[&<>"']/g, ch=>({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' })[ch]);
}
const shortDate = iso => iso ? iso.slice(5).replace('-', '.') : '';

export async function initializeTrials(){
  try{
    const items = await loadAllTrials();
    replaceTrialItems(items);
    trialState.usingSeed = false;
  }catch(e){
    console.error('trialCampaigns read failed:', e);
    replaceTrialItems(SEED_TRIALS);
    trialState.usingSeed = true;
  }
  trialState.loaded = true;
}

function categoriesInUse(items){
  const used = new Set(items.map(i=>i.category).filter(Boolean));
  const known = TRIAL_CATEGORIES.filter(c=>used.has(c));
  const extra = [...used].filter(c=>!TRIAL_CATEGORIES.includes(c)).sort();
  return ['전체', ...known, ...extra];
}

export function setTrialFilter(category){
  trialState.filter = category;
  renderTrials();
}

function trialCard(item, past){
  return `<div class="card trial-card${past ? ' past' : ''}" role="button" tabindex="0" data-action="trial-detail" data-id="${escapeAttr(item.id)}">
    <div class="trial-top"><span class="hall-badge">${escapeHtml(item.category)}</span>${item.deadline ? `<span class="trial-deadline">~${shortDate(item.deadline)}</span>` : ''}</div>
    <div class="trial-name">${escapeHtml(item.name)}</div>
    ${item.summary ? `<div class="trial-summary">${escapeHtml(item.summary)}</div>` : ''}
    <div class="trial-meta">${item.collectedAt ? `수집 ${shortDate(item.collectedAt)}` : ''}</div>
  </div>`;
}

export function renderTrials(){
  const chips = document.getElementById('trialChips');
  const list = document.getElementById('trialList');
  if(!chips || !list) return;
  if(!trialState.loaded){ list.innerHTML = '<div class="loading">불러오는 중...</div>'; return; }
  const cats = categoriesInUse(trialState.items);
  if(!cats.includes(trialState.filter)) trialState.filter = '전체';
  chips.innerHTML = cats.map(c=>`<button type="button" class="chip ${c===trialState.filter?'active':''}" data-trial-filter="${escapeAttr(c)}">${escapeHtml(c)}</button>`).join('');

  const today = todayIso();
  const filtered = sortTrials(trialState.items).filter(i=>trialState.filter==='전체' || i.category===trialState.filter);
  const open = filtered.filter(i=>isTrialOpen(i, today));
  const past = filtered.filter(i=>!isTrialOpen(i, today));
  let html = open.length
    ? open.map(i=>trialCard(i, false)).join('')
    : `<div class="empty">${trialState.items.length ? '지금 모집 중인 체험단이 없어요.' : '아직 올라온 체험단이 없어요.'}</div>`;
  if(past.length){
    html += `<details class="fold trial-past"><summary><h3>지난 체험단 ${past.length}건</h3></summary>${past.map(i=>trialCard(i, true)).join('')}</details>`;
  }
  list.innerHTML = html;
}

document.getElementById('trialChips')?.addEventListener('click', e=>{
  const btn = e.target.closest('[data-trial-filter]');
  if(btn) setTrialFilter(btn.dataset.trialFilter);
});

export function openTrialDetail(id){
  const item = trialState.items.find(x=>x.id===id);
  if(!item) return;
  trialState.viewingId = id;
  document.getElementById('trial_d_category').textContent = item.category || '';
  document.getElementById('trial_d_name').textContent = item.name || '';
  document.getElementById('trial_d_summary').textContent = item.summary || '-';
  document.getElementById('trial_d_deadline').textContent = item.deadline ? item.deadline.replaceAll('-', '.') : '원문에서 확인해 주세요';
  document.getElementById('trial_d_collected').textContent = [item.collectedAt ? item.collectedAt.replaceAll('-', '.') : '', item.addedBy || ''].filter(Boolean).join(' · ') || '-';
  const open = document.getElementById('trial_d_open');
  if(isSafeLink(item.link)){ open.href = item.link; open.style.display = ''; }
  else{ open.removeAttribute('href'); open.style.display = 'none'; }
  showOverlay('trialDetailOverlay');
}
export function closeTrialDetail(){ hideOverlay('trialDetailOverlay'); }

export async function requestDeleteTrial(){
  const item = trialState.items.find(x=>x.id===trialState.viewingId);
  if(!item) return;
  if(trialState.usingSeed){ toast('실시간 데이터에 연결된 뒤 다시 시도해 주세요', 3000); return; }
  const ok = await verify(item, 'trialCampaigns');
  if(!ok) return;
  if(!confirm('이 체험단을 삭제할까요?')) return;
  let result;
  try{ result = await withTimeout(deleteTrial(item.id, s=>toast(s, 30000)), 12000); }
  catch(e){ result = {ok:false, error: e && e.message==='timeout' ? 'timeout' : String(e)}; }
  if(!result.ok){ toast('삭제 실패: ' + (result.error || '알 수 없는 오류'), 6000); return; }
  trialState.items = trialState.items.filter(x=>x.id!==item.id);
  closeTrialDetail();
  renderTrials();
  toast('삭제되었습니다');
}

export function openTrialForm(){
  document.getElementById('trialForm').reset();
  showOverlay('trialFormOverlay');
}
export function closeTrialForm(){ hideOverlay('trialFormOverlay'); }

document.getElementById('trialForm')?.addEventListener('submit', async e=>{
  e.preventDefault();
  const value = id => document.getElementById(id).value.trim();
  const category = value('trial_category');
  const name = value('trial_name');
  const summary = value('trial_summary');
  const link = value('trial_link');
  const deadline = value('trial_deadline');
  if(!category || !name || !link){ toast('분류, 업체·계정 이름, 원문 링크를 입력해 주세요'); return; }
  if(!isSafeLink(link)){ toast('원문 링크는 https:// 로 시작하는 주소로 넣어 주세요', 3500); return; }
  const id = trialIdFromLink(link) || createTrialId();
  if(trialState.items.some(x=>x.id===id || x.link===link)){ toast('이미 올라온 글이에요', 3000); return; }
  const data = { category, name, link, collectedAt: todayIso(), createdAt: new Date().toISOString(), source: 'site' };
  if(summary) data.summary = summary;
  if(deadline) data.deadline = deadline;

  const submitBtn = document.querySelector('#trialForm button[type="submit"]');
  if(submitBtn){ submitBtn.disabled = true; submitBtn.textContent = '저장 중...'; }
  let result;
  try{ result = await withTimeout(saveTrial(id, data, s=>{ if(submitBtn) submitBtn.textContent = s; }), 12000); }
  catch(err){ result = {ok:false, error: err && err.message==='timeout' ? 'timeout' : String(err)}; }
  if(submitBtn){ submitBtn.disabled = false; submitBtn.textContent = '올리기'; }
  if(!result.ok){ toast('저장 실패: ' + (result.error || '알 수 없는 오류'), 6000); return; }
  trialState.items.push({ id, ...data });
  closeTrialForm();
  renderTrials();
  toast('올렸어요');
});
