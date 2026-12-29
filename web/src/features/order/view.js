/* 식순 짜기 화면. 식순은 이 기기의 브라우저(localStorage)에만 저장하고 서버로 보내지 않는다. */
import { copyText } from '../../ui/clipboard.js';
import { toast } from '../../ui/toast.js';
import {
  ADDABLE, HALLS, MAX_MINUTES, MIN_MINUTES, STEP_LIBRARY, STORAGE_KEY,
  clampMinutes, defaultPlan, effectiveMinutes, hallExtra, insertStep, makeCustomStep,
  moveStep, moveStepTo, planToText, prepList, removeStep, sanitizePlan, startTimes,
  timeVerdict, totalMinutes,
} from './data.js';

let plan = null;
let openId = null;      // 펼쳐서 고치는 중인 순서
let memoOpenId = null;  // 메모 칸을 연 순서
let addOpen = false;    // "순서 넣기" 목록이 펼쳐졌는지
let mode = 'edit';      // 'edit' | 'sheet'

const $ = id=>document.getElementById(id);
function esc(v){ const d = document.createElement('div'); d.textContent = v == null ? '' : String(v); return d.innerHTML; }
function attr(v){ return String(v ?? '').replace(/[&<>"']/g, ch=>({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' })[ch]); }

function load(){
  try{ plan = sanitizePlan(JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null')); }
  catch(e){ plan = defaultPlan(); }
}
function save(){
  try{ localStorage.setItem(STORAGE_KEY, JSON.stringify(plan)); }catch(e){ /* 저장 공간이 막힌 브라우저: 이번 화면에서만 유지 */ }
}

export function initOrder(){
  if(!$('orderApp')) return;
  if(!plan) load();
  fillInfo();
  renderAll();
}

function fillInfo(){
  const i = plan.info;
  $('ord_groom').value = i.groom; $('ord_bride').value = i.bride;
  $('ord_date').value = i.date; $('ord_time').value = i.time;
  $('ord_hall').value = i.hall; $('ord_target').value = String(plan.target);
}

function renderAll(){
  $('orderEdit').hidden = mode !== 'edit';
  $('orderSheet').hidden = mode !== 'sheet';
  if(mode === 'edit'){ renderSummary(); renderList(); renderAdd(); }
  else renderSheet();
}

function renderSummary(){
  const total = totalMinutes(plan.steps, plan.info.hall);
  const v = timeVerdict(total, plan.target);
  const box = $('orderSummary');
  box.className = 'order-summary ' + (v.ok ? 'ok' : 'over');
  box.innerHTML = `<b>총 ${total}분</b><span>${esc(v.text)}</span>`;
}

function stepRow(s, i, at){
  const lib = STEP_LIBRARY[s.key];
  const plus = hallExtra(s, plan.info.hall);
  const open = s.id === openId;
  const sub = [s.who, s.memo].filter(Boolean).join(' · ');
  let editor = '';
  if(open){
    const choices = lib ? lib.who : [];
    const whoChips = choices.length > 1 ? choices.map(w=>`<button type="button" class="chip ${w===s.who?'active':''}" data-ord="who" data-val="${attr(w)}">${esc(w)}</button>`).join('') : '';
    const showMemo = Boolean(s.memo) || memoOpenId === s.id;
    editor = `<div class="ord-editor">
      ${s.key === 'custom' ? `<input class="ord-input ord-input-sm" data-ord="title" maxlength="30" aria-label="순서 이름" value="${attr(s.title)}">` : ''}
      ${whoChips ? `<div class="chips ord-who" role="group" aria-label="누가·어떻게">${whoChips}</div>` : ''}
      ${showMemo ? `<input class="ord-input ord-input-sm" data-ord="memo" maxlength="120" aria-label="메모" placeholder="메모 (예: 축가는 친구 ○○, MR 준비 완료)" value="${attr(s.memo)}">` : ''}
      <div class="ord-tools">
        <div class="ord-stepper" role="group" aria-label="걸리는 시간">
          <button type="button" class="ord-btn" data-ord="minus" aria-label="1분 줄이기" ${s.minutes<=MIN_MINUTES?'disabled':''}>−</button>
          <span>${clampMinutes(s.minutes)}분</span>
          <button type="button" class="ord-btn" data-ord="plus" aria-label="1분 늘리기" ${s.minutes>=MAX_MINUTES?'disabled':''}>+</button>
        </div>
        ${showMemo ? '' : '<button type="button" class="ord-btn ord-btn-text" data-ord="memo-open">+ 메모</button>'}
        <button type="button" class="ord-btn" data-ord="up" aria-label="위로" ${i===0?'disabled':''}>▲</button>
        <button type="button" class="ord-btn" data-ord="down" aria-label="아래로" ${i===plan.steps.length-1?'disabled':''}>▼</button>
        <button type="button" class="ord-btn ord-btn-text ord-del" data-ord="remove">빼기</button>
      </div>
      ${plus ? `<p class="ord-note-sm">${esc(plan.info.hall)}은 신부 입장에 1분이 더해져요 (${esc(plus.note)})</p>` : ''}
    </div>`;
  }
  return `<li class="ord-item${open?' open':''}" data-id="${attr(s.id)}">
    <div class="ord-row">
      <span class="ord-handle" aria-label="끌어서 순서 옮기기" title="끌어서 옮기기">⠿</span>
      <button type="button" class="ord-main" data-ord="toggle" aria-expanded="${open}">
        <span class="ord-no">${i + 1}</span>
        <span class="ord-text"><span class="ord-title">${esc(s.title)}</span>${sub ? `<span class="ord-sub">${esc(sub)}</span>` : ''}</span>
        <span class="ord-min">${at ? `<span class="ord-at">${at}</span>` : ''}<span>${effectiveMinutes(s, plan.info.hall)}분</span>${plus ? `<span class="ord-plus">+${plus.minutes} ${esc(plus.note)}</span>` : ''}</span>
      </button>
    </div>
    ${editor}
  </li>`;
}

function renderList(){
  const times = startTimes(plan.steps, plan.info.time, plan.info.hall);
  $('orderList').innerHTML = plan.steps.map((s, i)=>stepRow(s, i, times[i])).join('');
}

function renderAdd(){
  const box = $('orderAdd');
  box.hidden = !addOpen;
  $('orderAddBtn').setAttribute('aria-expanded', String(addOpen));
  if(!addOpen) return;
  const have = new Set(plan.steps.map(s=>s.key));
  const opts = ADDABLE.filter(a=>!have.has(a.key)).map(a=>{
    const lib = STEP_LIBRARY[a.key];
    return `<button type="button" class="ord-add-opt" data-ord-add="${attr(a.key)}"><b>${esc(lib.title)} · ${lib.minutes}분</b><span>${esc(a.note)}</span></button>`;
  }).join('');
  box.innerHTML = `${opts || '<p class="muted">넣을 수 있는 순서는 다 들어가 있어요.</p>'}
    <div class="ord-custom">
      <input id="ord_custom" class="ord-input" maxlength="30" placeholder="직접 적기 (예: 신랑 신부 세레머니)">
      <button type="button" class="btn btn-outline" data-ord-add="custom">넣기</button>
    </div>`;
}

function renderSheet(){
  const i = plan.info;
  const total = totalMinutes(plan.steps, i.hall);
  const times = startTimes(plan.steps, i.time, i.hall);
  const names = [i.groom, i.bride].filter(Boolean).join(' ♥ ');
  const when = [i.date, i.time].filter(Boolean).join(' ');
  const rows = plan.steps.map((s, k)=>{
    const plus = hallExtra(s, i.hall);
    const sub = [s.who, s.memo, plus ? `+${plus.minutes}분 ${plus.note}` : ''].filter(Boolean).join(' · ');
    return `<tr>${i.time ? `<td class="ord-at">${times[k]}</td>` : ''}<td><b>${k + 1}. ${esc(s.title)}</b>${sub ? `<div class="ord-sub">${esc(sub)}</div>` : ''}</td><td class="ord-min">${effectiveMinutes(s, i.hall)}분</td></tr>`;
  }).join('');
  const prep = prepList(plan.steps);
  $('orderSheetBody').innerHTML = `
    <div class="kicker">ORDER OF CEREMONY</div>
    <h3 class="ord-sheet-title">${names ? esc(names) + ' ' : ''}식순표</h3>
    ${when || i.hall ? `<p class="muted">${esc([when, i.hall].filter(Boolean).join(' · '))}</p>` : ''}
    <p class="ord-sheet-total">총 ${total}분 · ${esc(timeVerdict(total, plan.target).text)}</p>
    <div class="table-wrap"><table class="list-table ord-sheet-table">
      <thead><tr>${i.time ? '<th>시각</th>' : ''}<th>순서</th><th>시간</th></tr></thead>
      <tbody>${rows}</tbody></table></div>
    ${prep.length ? `<h3 class="ord-prep-title">미리 챙길 것</h3><ul class="ord-prep">${prep.map(p=>`<li><b>${esc(p.title)}</b> ${esc(p.text)}</li>`).join('')}</ul>` : ''}`;
}

/* ---------- 이미지 저장: 캔버스에 직접 그린다 (외부 라이브러리 없음) ---------- */
function wrap(ctx, text, maxW){
  const out = []; let line = '';
  for(const ch of String(text)){
    const next = line + ch;
    if(ctx.measureText(next).width > maxW && line){ out.push(line); line = ch; }
    else line = next;
  }
  if(line) out.push(line);
  return out;
}
function drawSheet(){
  const W = 1080, P = 72, font = getComputedStyle(document.body).fontFamily || 'sans-serif';
  const i = plan.info;
  const total = totalMinutes(plan.steps, i.hall);
  const times = startTimes(plan.steps, i.time, i.hall);
  const prep = prepList(plan.steps);
  const measure = document.createElement('canvas').getContext('2d');
  const blocks = [];
  const add = (text, size, weight, color, gap = 10, x = P, maxW = W - P * 2)=>{
    measure.font = `${weight} ${size}px ${font}`;
    blocks.push({ lines:wrap(measure, text, maxW), size, weight, color, gap, x, lh:Math.round(size * 1.45) });
  };
  const names = [i.groom, i.bride].filter(Boolean).join(' ♥ ');
  add('ORDER OF CEREMONY', 26, 700, '#3F7357', 14);
  add((names ? names + ' ' : '') + '식순표', 56, 800, '#15171B', 12);
  const meta = [[i.date, i.time].filter(Boolean).join(' '), i.hall].filter(Boolean).join(' · ');
  if(meta) add(meta, 30, 500, '#565C67', 8);
  add(`총 ${total}분 · ${timeVerdict(total, plan.target).text}`, 32, 700, '#2E5A43', 36);
  plan.steps.forEach((s, k)=>{
    const plus = hallExtra(s, i.hall);
    const head = `${times[k] ? times[k] + '   ' : ''}${k + 1}. ${s.title}   ${effectiveMinutes(s, i.hall)}분`;
    add(head, 36, 700, '#15171B', 4);
    const sub = [s.who, s.memo, plus ? `+${plus.minutes}분 ${plus.note}` : ''].filter(Boolean).join(' · ');
    if(sub) add(sub, 28, 500, '#565C67', 4, P + 40, W - P * 2 - 40);
    blocks[blocks.length - 1].gap = 22;
  });
  if(prep.length){
    blocks[blocks.length - 1].gap = 60;
    add('미리 챙길 것', 34, 800, '#2E5A43', 12);
    prep.forEach(p=>add(`· ${p.title}: ${p.text}`, 28, 500, '#15171B', 8));
  }
  add('더뉴컨벤션 예신예랑 정보공유', 24, 600, '#676C76', 0);
  const H = P + blocks.reduce((h, b)=>h + b.lines.length * b.lh + b.gap, 0) + P;
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#F4F7F5'; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = '#3F7357'; ctx.fillRect(0, 0, W, 14);
  let y = P;
  ctx.textBaseline = 'top';
  for(const b of blocks){
    ctx.font = `${b.weight} ${b.size}px ${font}`; ctx.fillStyle = b.color;
    for(const line of b.lines){ ctx.fillText(line, b.x, y); y += b.lh; }
    y += b.gap;
  }
  return c;
}
async function saveImage(){
  try{
    const canvas = drawSheet();
    const blob = await new Promise(res=>canvas.toBlob(res, 'image/png'));
    if(!blob) throw new Error('no image');
    const file = new File([blob], '식순표.png', { type:'image/png' });
    if(navigator.canShare && navigator.canShare({ files:[file] })){
      try{ await navigator.share({ files:[file], title:'식순표' }); return; }
      catch(e){ if(e && e.name === 'AbortError') return; }
    }
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = '식순표.png';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(()=>URL.revokeObjectURL(url), 4000);
    toast('식순표 이미지를 저장했어요');
  }catch(e){
    console.error(e);
    toast('이 브라우저에서는 이미지 저장이 안 돼요. 글로 복사해 주세요', 3500);
  }
}

/* ---------- 고치기 ---------- */
function update(fn, opts = {}){
  fn();
  save();
  if(opts.listOnly){ renderSummary(); renderList(); }
  else renderAll();
}
function stepById(id){ return plan.steps.find(s=>s.id === id); }

function onClick(e){
  const addBtn = e.target.closest('[data-ord-add]');
  if(addBtn){
    const key = addBtn.dataset.ordAdd;
    if(key === 'custom'){
      const input = $('ord_custom');
      const title = input.value.trim();
      if(!title){ toast('순서 이름을 적어 주세요'); input.focus(); return; }
      const step = makeCustomStep(title);
      update(()=>{
        const marchIdx = plan.steps.findIndex(s=>s.key === 'march');
        plan.steps.splice(marchIdx === -1 ? plan.steps.length : marchIdx, 0, step);
        openId = step.id; addOpen = false;
      });
    }else update(()=>{ plan.steps = insertStep(plan.steps, key); addOpen = false; });
    toast('순서를 넣었어요');
    return;
  }
  const btn = e.target.closest('[data-ord]');
  if(!btn) return;
  const li = btn.closest('.ord-item');
  const id = li && li.dataset.id;
  const s = id && stepById(id);
  switch(btn.dataset.ord){
    case 'toggle': openId = openId === id ? null : id; memoOpenId = null; renderList(); break;
    case 'memo-open': memoOpenId = id; renderList(); { const m = document.querySelector(`.ord-item[data-id="${CSS.escape(id)}"] [data-ord="memo"]`); if(m) m.focus(); } break;
    case 'who': update(()=>{ s.who = btn.dataset.val; }); break;
    case 'minus': update(()=>{ s.minutes = clampMinutes(s.minutes - 1); }); break;
    case 'plus': update(()=>{ s.minutes = clampMinutes(s.minutes + 1); }); break;
    case 'up': update(()=>{ plan.steps = moveStep(plan.steps, id, -1); }); break;
    case 'down': update(()=>{ plan.steps = moveStep(plan.steps, id, 1); }); break;
    case 'remove':
      update(()=>{ plan.steps = removeStep(plan.steps, id); openId = null; });
      toast(`${s.title}을(를) 뺐어요`);
      break;
  }
}
function onInput(e){
  const el = e.target;
  const li = el.closest('.ord-item');
  const s = li && stepById(li.dataset.id);
  if(!s) return;
  if(el.dataset.ord === 'memo'){ s.memo = el.value.slice(0, 120); save(); }
  if(el.dataset.ord === 'title'){ s.title = el.value.slice(0, 30) || s.title; save(); }
}
function onChangeStep(){ renderList(); }

/* ---------- 끌어서 옮기기 (마우스·터치 모두 pointer 이벤트로) ---------- */
let drag = null;
function onPointerDown(e){
  const handle = e.target.closest('.ord-handle');
  if(!handle) return;
  const li = handle.closest('.ord-item');
  if(!li) return;
  e.preventDefault();
  openId = null;
  const list = $('orderList');
  if(list.querySelector('.ord-editor')){ renderList(); }
  const item = list.querySelector(`.ord-item[data-id="${CSS.escape(li.dataset.id)}"]`);
  const rect = item.getBoundingClientRect();
  drag = { id:item.dataset.id, item, startY:e.clientY, offset:e.clientY - rect.top, pointerId:e.pointerId };
  item.classList.add('dragging');
  item.style.transform = 'translateY(0px)';
  try{ handle.setPointerCapture(e.pointerId); }catch(err){ /* 일부 브라우저는 지원 안 함 */ }
  document.addEventListener('pointermove', onPointerMove, { passive:false });
  document.addEventListener('pointerup', onPointerUp);
  document.addEventListener('pointercancel', onPointerUp);
}
function onPointerMove(e){
  if(!drag || e.pointerId !== drag.pointerId) return;
  e.preventDefault();
  const list = $('orderList');
  const { item } = drag;
  item.style.transform = `translateY(${e.clientY - drag.startY}px)`;
  const others = [...list.children].filter(el=>el !== item);
  let before = null;
  for(const el of others){
    const r = el.getBoundingClientRect();
    if(e.clientY < r.top + r.height / 2){ before = el; break; }
  }
  const currentNext = item.nextElementSibling;
  if(before !== currentNext){
    const oldTop = item.getBoundingClientRect().top;
    list.insertBefore(item, before);
    const newTop = item.getBoundingClientRect().top;
    drag.startY += newTop - oldTop;
    item.style.transform = `translateY(${e.clientY - drag.startY}px)`;
    [...list.children].forEach((el, k)=>{ const no = el.querySelector('.ord-no'); if(no) no.textContent = String(k + 1); });
  }
  const edge = 70;
  if(e.clientY < edge) window.scrollBy(0, -12);
  else if(e.clientY > window.innerHeight - edge) window.scrollBy(0, 12);
}
function onPointerUp(){
  if(!drag) return;
  const list = $('orderList');
  const to = [...list.children].indexOf(drag.item);
  const id = drag.id;
  drag.item.classList.remove('dragging');
  drag.item.style.transform = '';
  drag = null;
  document.removeEventListener('pointermove', onPointerMove);
  document.removeEventListener('pointerup', onPointerUp);
  document.removeEventListener('pointercancel', onPointerUp);
  update(()=>{ plan.steps = moveStepTo(plan.steps, id, to); }, { listOnly:true });
}

function bind(){
  const app = $('orderApp');
  if(!app || app.dataset.bound) return;
  app.dataset.bound = '1';
  app.addEventListener('click', onClick);
  app.addEventListener('input', onInput);
  $('orderList').addEventListener('pointerdown', onPointerDown);
  const infoMap = { ord_groom:'groom', ord_bride:'bride', ord_date:'date', ord_time:'time' };
  Object.entries(infoMap).forEach(([elId, key])=>{
    $(elId).addEventListener('input', e=>{ plan.info[key] = e.target.value.slice(0, key === 'date' ? 10 : 20); save(); if(key === 'time') onChangeStep(); });
  });
  $('ord_hall').addEventListener('change', e=>{ update(()=>{ plan.info.hall = HALLS.includes(e.target.value) ? e.target.value : ''; }, { listOnly:true }); });
  $('ord_target').addEventListener('change', e=>{ update(()=>{ plan.target = Number(e.target.value) || 30; }, { listOnly:true }); });
  $('orderAddBtn').addEventListener('click', ()=>{ addOpen = !addOpen; renderAdd(); });
  $('orderSheetBtn').addEventListener('click', ()=>{ mode = 'sheet'; renderAll(); window.scrollTo(0, 0); });
  $('orderBackBtn').addEventListener('click', ()=>{ mode = 'edit'; renderAll(); });
  $('orderCopyBtn').addEventListener('click', async ()=>{
    const ok = await copyText(planToText(plan));
    toast(ok ? '식순표를 복사했어요. 카톡에 붙여 넣어 보내세요' : '복사가 안 됐어요. 화면을 길게 눌러 복사해 주세요', 3000);
  });
  $('orderImageBtn').addEventListener('click', saveImage);
  $('orderResetBtn').addEventListener('click', ()=>{
    if(!confirm('지금 식순을 지우고 기본 식순으로 되돌릴까요? 예식 정보는 그대로 둬요.')) return;
    const info = plan.info, target = plan.target;
    update(()=>{ plan = { ...defaultPlan(), info, target }; openId = null; addOpen = false; });
    toast('기본 식순으로 되돌렸어요');
  });
}

export function openOrder(){
  bind();
  initOrder();
}
