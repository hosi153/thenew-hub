/* Extracted in stage 3 of docs/PERFORMANCE_REFACTORING_PLAN.md.
   Generic overlay/modal + password-prompt flow used by every feature (hall
   schedule, matching codes, checklist). */
import { authenticateItem } from '../security/password.js';
import { computeProofs, detectSecurityMode, proveOnServer, rememberCredential } from '../security/secure-rest.js';
import { toast } from './toast.js';

export function showOverlay(id){
  const overlay = document.getElementById(id);
  if(!overlay) return;
  overlay._returnFocus = document.activeElement;
  overlay.setAttribute('aria-hidden','false');
  overlay.classList.add('show');
  pushOverlayGuard();
  requestAnimationFrame(()=>{
    const focusTarget = overlay.querySelector('input:not([type="hidden"]), select, textarea, button');
    // preventScroll: 긴 팝업에서 아래쪽 버튼에 포커스가 가며 내용이 바닥까지 내려가 보이던 문제
    if(focusTarget) focusTarget.focus({ preventScroll:true });
    const modal = overlay.querySelector('.modal');
    if(modal) modal.scrollTop = 0;
  });
}
export function hideOverlay(id){
  const overlay = document.getElementById(id);
  if(!overlay) return;
  overlay.classList.remove('show');
  overlay.setAttribute('aria-hidden','true');
  const returnFocus = overlay._returnFocus;
  if(returnFocus && returnFocus.isConnected) returnFocus.focus();
  overlay._returnFocus = null;
  scheduleOverlayGuardCleanup();
}

/* ---- 휴대폰 뒤로가기로 팝업 닫기 ----
   팝업이 열리면 같은 주소로 기록을 하나 쌓아 둔다(overlayGuard). 뒤로가기를 누르면
   그 기록만 빠지고, main.js의 popstate 처리기가 handleOverlayPopstate()로 맨 위
   팝업을 닫는다. 팝업을 버튼으로 닫아 더 열린 팝업이 없으면 쌓아 둔 기록을 직접
   되돌려, 다음 뒤로가기가 '아무 일도 안 일어나는' 한 번이 되지 않게 한다. */
let ignoredPops = 0;
function openOverlays(){ return Array.from(document.querySelectorAll('.overlay.show')); }
function onGuardEntry(){ return !!(history.state && history.state.overlayGuard); }
function pushOverlayGuard(){
  if(!history.pushState || onGuardEntry()) return;
  history.pushState({overlayGuard:true}, '', location.href);
}
function scheduleOverlayGuardCleanup(){
  // 닫자마자 다른 팝업이 이어서 열리는 흐름(상세 → 수정)이 있어 한 틱 뒤에 확인한다.
  setTimeout(()=>{
    if(openOverlays().length===0 && onGuardEntry()){
      ignoredPops++;
      history.back();
    }
  }, 0);
}
/* popstate 때 부른다. 팝업 관련 기록 이동이면 처리하고 true를 돌려준다. */
export function handleOverlayPopstate(closeOverlay){
  if(ignoredPops>0){ ignoredPops--; return true; }
  const open = openOverlays();
  if(!open.length) return false;
  const pw = document.getElementById('pwOverlay');
  const top = pw && pw.classList.contains('show') ? pw : open[open.length-1];
  closeOverlay(top);
  if(openOverlays().length>0) pushOverlayGuard();
  return true;
}
let pwResolver = null;
export function askPassword(title){
  document.getElementById('pwTitle').textContent = title || '비밀번호 확인';
  document.getElementById('pwInput').value = '';
  document.getElementById('pwError').style.display = 'none';
  showOverlay('pwOverlay');
  return new Promise(resolve=>{ pwResolver = resolve; });
}
export function cancelPwPrompt(){
  hideOverlay('pwOverlay');
  if(pwResolver){ pwResolver(null); pwResolver = null; }
}
export function submitPwPrompt(){
  const val = document.getElementById('pwInput').value;
  hideOverlay('pwOverlay');
  if(pwResolver){ pwResolver(val); pwResolver = null; }
}
document.getElementById('pwInput').addEventListener('keydown', e=>{
  if(e.key==='Enter'){ e.preventDefault(); submitPwPrompt(); }
});

/* Returns true if the entered password matches the item's own password OR the
   admin master password.
   - Security v2 rules live: the server checks it (see security/secure-rest.js)
     and the proof is kept for the edit/delete that follows. Pass the
     collection so the right document is checked.
   - Old rules still live: compared locally against the hash in the item, as before. */
export async function verify(item, collection){
  if(!item) return false;
  let mode = collection ? await detectSecurityMode() : 'legacy';
  if(mode === 'unknown') mode = item.pwHash ? 'legacy' : 'v2';
  const check = mode === 'v2'
    ? pw => checkOnServer(item, collection, pw)
    : async pw => (await authenticateItem(item, pw)) ? 'ok' : 'wrong';

  const pw = await askPassword('비밀번호 확인');
  if(pw===null) return false;
  let outcome = await check(pw);
  if(outcome === 'ok') return true;
  if(outcome === 'error') return false;
  showOverlay('pwOverlay');
  document.getElementById('pwError').style.display='block';
  const retry = await new Promise(resolve=>{ pwResolver = resolve; });
  hideOverlay('pwOverlay');
  if(retry===null) return false;
  outcome = await check(retry);
  return outcome === 'ok';
}

async function checkOnServer(item, collection, pw){
  toast('비밀번호 확인 중', 20000);
  const proofs = await computeProofs(item, pw);
  const result = await proveOnServer(collection, item.id, proofs);
  if(result.ok){
    toast('확인됐어요', 1200);
    rememberCredential(collection, item.id, proofs);
    return 'ok';
  }
  if(result.denied){ toast('비밀번호가 맞지 않아요', 1800); return 'wrong'; }
  toast('비밀번호를 확인하지 못했어요. 인터넷 연결을 확인하고 다시 시도해 주세요', 5000);
  return 'error';
}
