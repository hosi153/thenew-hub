/* 식순 짜기 — 기본 식순, 넣을 수 있는 순서, 시간 계산.
   화면(view.js)과 떨어져 있어 node 테스트에서 바로 불러 쓸 수 있다. */

export const STORAGE_KEY = 'thenew-order-v1';
export const DEFAULT_TARGET = 30;
export const MIN_MINUTES = 1;
export const MAX_MINUTES = 20;

/* key: 같은 순서를 두 번 넣지 않도록 쓰는 이름표
   who: 고를 수 있는 진행 방식 (첫 번째가 기본값)
   prep: 식순표 아래 "미리 챙길 것"에 들어가는 한 줄 */
export const STEP_LIBRARY = {
  opening:   { title:'개회사', minutes:1, who:['사회자'], prep:'' },
  show:      { title:'뮤지컬·성악 공연', minutes:3, who:['뮤지컬', '성악', '뮤지컬 + 성악'], prep:'뮤지컬과 성악 중 무엇으로 할지 홀에 알려 두기' },
  parents:   { title:'양가 부모님 입장', minutes:2, who:['양가 부모님 함께', '신랑 측 → 신부 측'], prep:'부모님께 입장 순서와 자리를 미리 알려드리기' },
  candle:    { title:'화촉 점화', minutes:3, who:['양가 어머님', '양가 부모님'], prep:'점화하실 분께 동선 알려드리기' },
  groom:     { title:'신랑 입장', minutes:2, who:['신랑 혼자', '신랑 행진 이벤트'], prep:'' },
  bride:     { title:'신부 입장', minutes:3, who:['아버님과 함께', '신부 혼자', '신랑과 함께'], prep:'함께 걷는 분과 걸음 속도 한 번 맞춰 보기' },
  bow:       { title:'맞절', minutes:1, who:['신랑 신부'], prep:'' },
  flower:    { title:'화동 입장', minutes:2, who:['화동'], prep:'화동 보호자께 대기 위치 알려드리기' },
  vow:       { title:'혼인 서약', minutes:2, who:['사회자 낭독', '신랑 신부 직접 낭독'], prep:'서약문 정해서 사회자께 보내기' },
  rings:     { title:'반지 교환', minutes:2, who:['신랑 신부'], prep:'반지 담당자 정하기' },
  declare:   { title:'성혼 선언', minutes:1, who:['사회자', '주례'], prep:'' },
  blessing:  { title:'덕담', minutes:3, who:['신랑 아버님', '신부 아버님', '양가 아버님'], prep:'덕담하실 분 정하고 미리 부탁드리기' },
  speech:    { title:'축사', minutes:3, who:['친구', '가족', '지인'], prep:'축사하실 분께 길이(2~3분) 알려드리기' },
  letter:    { title:'편지 낭독', minutes:3, who:['신랑', '신부', '신랑 신부'], prep:'편지 미리 써 두기' },
  song:      { title:'축가', minutes:4, who:['지인', '축가 업체', '신랑'], prep:'축가 부를 분과 MR 파일 정하기' },
  preVideo:  { title:'식전영상', minutes:3, who:['식 시작 전 상영'], prep:'식전영상 파일을 홀에 미리 보내고 재생 확인하기' },
  midVideo:  { title:'식중영상', minutes:3, who:['식 중간 상영'], prep:'식중영상 파일을 홀에 미리 보내고 재생 확인하기' },
  greet:     { title:'부모님·하객 인사', minutes:3, who:['신부 측 → 신랑 측 → 하객', '신랑 측 → 신부 측 → 하객'], prep:'인사 순서를 부모님께 미리 알려드리기' },
  march:     { title:'행진', minutes:2, who:['신랑 신부', '축포·이벤트 포함'], prep:'행진곡 정하기' },
};

/* 처음 열면 채워지는 식순 */
export const DEFAULT_ORDER = ['opening', 'show', 'candle', 'groom', 'bride', 'bow', 'vow', 'declare', 'blessing', 'song', 'greet', 'march'];

/* "순서 넣기"에서 고를 수 있는 것과, 넣을 때 들어갈 자리(이 순서 바로 앞) */
export const ADDABLE = [
  { key:'parents', before:'candle', note:'화촉 점화 앞에 들어가요' },
  { key:'flower', before:'vow', note:'혼인 서약 앞에 들어가요' },
  { key:'rings', before:'declare', note:'성혼 선언 앞에 들어가요' },
  { key:'speech', before:'song', note:'축가 앞에 들어가요' },
  { key:'letter', before:'greet', note:'부모님 인사 앞에 들어가요' },
  { key:'preVideo', before:'opening', note:'개회사 앞, 맨 처음에 들어가요' },
  { key:'midVideo', before:'greet', note:'부모님 인사 앞에 들어가요' },
];

let seq = 0;
export function newId(){ seq += 1; return 's' + Date.now().toString(36) + seq.toString(36); }

export function makeStep(key){
  const lib = STEP_LIBRARY[key];
  return { id:newId(), key, title:lib.title, minutes:lib.minutes, who:lib.who[0], memo:'' };
}
export function makeCustomStep(title, minutes = 3){
  return { id:newId(), key:'custom', title:String(title || '').trim().slice(0, 30), minutes:clampMinutes(minutes), who:'', memo:'' };
}

export function defaultPlan(){
  return { info:{ groom:'', bride:'', date:'', time:'', hall:'' }, target:DEFAULT_TARGET, steps:DEFAULT_ORDER.map(makeStep) };
}

export function clampMinutes(n){
  const v = Math.round(Number(n));
  if(!Number.isFinite(v)) return MIN_MINUTES;
  return Math.min(MAX_MINUTES, Math.max(MIN_MINUTES, v));
}

/* 홀 선택. 더뉴홀은 신부가 엘리베이터로 내려와 입장해서 신부 입장에 1분이 더 든다 */
export const HALLS = ['제니스홀', '르노브홀', '더뉴홀'];
export const HALL_EXTRA = { '더뉴홀': { key:'bride', minutes:1, note:'엘베 시간' } };

export function hallExtra(step, hall){
  const rule = HALL_EXTRA[hall];
  return rule && step.key === rule.key ? rule : null;
}
/* 화면·합계에 쓰는 실제 시간 = 직접 정한 시간 + 홀 추가 시간 */
export function effectiveMinutes(step, hall){
  const extra = hallExtra(step, hall);
  return clampMinutes(step.minutes) + (extra ? extra.minutes : 0);
}

export function totalMinutes(steps, hall = ''){ return steps.reduce((sum, s)=>sum + effectiveMinutes(s, hall), 0); }

/* 'HH:MM' + 분 → 'HH:MM' (자정 넘으면 다음 날 시각 그대로) */
export function addMinutes(hhmm, mins){
  const m = /^(\d{1,2}):(\d{2})$/.exec(hhmm || '');
  if(!m) return '';
  const t = (Number(m[1]) * 60 + Number(m[2]) + mins) % (24 * 60);
  return String(Math.floor(t / 60)).padStart(2, '0') + ':' + String(t % 60).padStart(2, '0');
}

/* 각 순서가 시작하는 시각. 예식 시각이 없으면 빈 문자열 */
export function startTimes(steps, time, hall = ''){
  let acc = 0;
  return steps.map(s=>{ const at = addMinutes(time, acc); acc += effectiveMinutes(s, hall); return at; });
}

export function insertStep(steps, key){
  if(steps.some(s=>s.key === key)) return steps;
  const rule = ADDABLE.find(a=>a.key === key);
  const step = makeStep(key);
  const idx = rule ? steps.findIndex(s=>s.key === rule.before) : -1;
  const out = steps.slice();
  if(idx === -1){
    const marchIdx = out.findIndex(s=>s.key === 'march');
    out.splice(marchIdx === -1 ? out.length : marchIdx, 0, step);
  }else out.splice(idx, 0, step);
  return out;
}

/* 드래그로 옮길 때: id 순서를 to 자리로 */
export function moveStepTo(steps, id, to){
  const i = steps.findIndex(s=>s.id === id);
  if(i === -1) return steps;
  const out = steps.slice();
  const [item] = out.splice(i, 1);
  out.splice(Math.max(0, Math.min(out.length, to)), 0, item);
  return out;
}

export function moveStep(steps, id, dir){
  const i = steps.findIndex(s=>s.id === id);
  const j = i + dir;
  if(i === -1 || j < 0 || j >= steps.length) return steps;
  const out = steps.slice();
  [out[i], out[j]] = [out[j], out[i]];
  return out;
}

export function removeStep(steps, id){ return steps.filter(s=>s.id !== id); }

export function prepList(steps){
  const seen = new Set();
  const out = [];
  for(const s of steps){
    const lib = STEP_LIBRARY[s.key];
    const line = lib && lib.prep;
    if(line && !seen.has(s.key)){ seen.add(s.key); out.push({ title:s.title, text:line }); }
  }
  return out;
}

export function timeVerdict(total, target){
  const diff = target - total;
  if(diff >= 0) return { ok:true, text:`목표 ${target}분 안에 들어와요 (여유 ${diff}분)` };
  return { ok:false, text:`목표 ${target}분보다 ${-diff}분 길어요` };
}

/* 카톡·문자로 보내기 좋은 글 */
export function planToText(plan){
  const { info, steps, target } = plan;
  const total = totalMinutes(steps, info.hall);
  const times = startTimes(steps, info.time, info.hall);
  const head = [];
  const names = [info.groom, info.bride].filter(Boolean).join(' ♥ ');
  head.push('[식순표]' + (names ? ' ' + names : ''));
  const when = [info.date, info.time].filter(Boolean).join(' ');
  if(when || info.hall) head.push([when, info.hall].filter(Boolean).join(' · '));
  head.push(`총 ${total}분 (${timeVerdict(total, target).text})`);
  const lines = steps.map((s, i)=>{
    const parts = [`${i + 1}. ${s.title}`, `${effectiveMinutes(s, info.hall)}분`];
    if(times[i]) parts.unshift(times[i]);
    const plus = hallExtra(s, info.hall);
    const extra = [s.who, s.memo, plus ? `${info.hall} +${plus.minutes}분, ${plus.note}` : ''].filter(Boolean).join(', ');
    return parts.join(' · ') + (extra ? ` (${extra})` : '');
  });
  const prep = prepList(steps).map(p=>`- ${p.title}: ${p.text}`);
  return [...head, '', ...lines, ...(prep.length ? ['', '미리 챙길 것', ...prep] : [])].join('\n');
}

/* 저장된 값이 깨졌거나 예전 모양이어도 화면이 멈추지 않도록 다듬는다 */
export function sanitizePlan(raw){
  const base = defaultPlan();
  if(!raw || typeof raw !== 'object' || !Array.isArray(raw.steps)) return base;
  const str = (v, max)=>typeof v === 'string' ? v.slice(0, max) : '';
  const info = raw.info && typeof raw.info === 'object' ? raw.info : {};
  const steps = raw.steps
    .filter(s=>s && typeof s === 'object' && typeof s.title === 'string' && s.title.trim())
    .slice(0, 30)
    .map(s=>({
      id: str(s.id, 40) || newId(),
      key: STEP_LIBRARY[s.key] ? s.key : 'custom',
      title: str(s.title, 30),
      minutes: clampMinutes(s.minutes),
      who: str(s.who, 40),
      memo: str(s.memo, 120),
    }));
  const target = [20, 25, 30, 35, 40, 45, 50, 60].includes(Number(raw.target)) ? Number(raw.target) : DEFAULT_TARGET;
  return {
    info: { groom:str(info.groom, 20), bride:str(info.bride, 20), date:str(info.date, 10), time:str(info.time, 5), hall:HALLS.includes(info.hall) ? info.hall : '' },
    target,
    steps: steps.length ? steps : base.steps,
  };
}
