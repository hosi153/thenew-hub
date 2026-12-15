/* 클립보드 복사 — navigator.clipboard가 막힌 환경(카톡 인앱 브라우저 등)에선 textarea로 대체 */
export async function copyText(text){
  try{
    await navigator.clipboard.writeText(text);
    return true;
  }catch(e){
    const ta = document.createElement('textarea');
    ta.value = text; ta.setAttribute('readonly',''); ta.style.position='fixed'; ta.style.opacity='0';
    document.body.appendChild(ta); ta.select();
    let ok = false;
    try{ ok = document.execCommand('copy'); }catch(e2){}
    document.body.removeChild(ta);
    return ok;
  }
}
