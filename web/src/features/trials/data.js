/* 체험단 데이터 규칙. 뮤즈 인수인계 문서(01_인수인계)와 같은 내용이다.
   필드: category(필수, 20자) name(필수, 60자) summary(300자) link(필수, https)
         region(40자) deadline(YYYY-MM-DD) collectedAt(YYYY-MM-DD) createdAt(ISO)
         addedBy source */
export const TRIAL_CATEGORIES = ['아이폰스냅', '본식스냅', '서브스냅', '드레스스냅', '헤메', '부케', '드레스', '축가', '사회', '영상', '기타'];

/* 마감일이 없는 글은 수집하고 이 기간이 지나면 목록에서 빠진다 (DB에는 남음) */
export const NO_DEADLINE_DAYS = 30;

export function todayIso(now = new Date()){
  return `${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,'0')}-${String(now.getDate()).padStart(2,'0')}`;
}

function addDays(iso, days){
  const [y, m, d] = iso.split('-').map(Number);
  const date = new Date(y, m-1, d + days);
  return todayIso(date);
}

export function isTrialOpen(item, today = todayIso()){
  if(item.deadline) return item.deadline >= today;
  const base = item.collectedAt || (item.createdAt || '').slice(0, 10);
  if(!base) return true;
  return addDays(base, NO_DEADLINE_DAYS) >= today;
}

export function isSafeLink(link){
  return typeof link === 'string' && /^https:\/\/[^\s<>"]+$/.test(link);
}

/* 같은 글을 두 번 올리지 않도록, 스레드 글 주소에서 문서 id를 만든다 */
export function trialIdFromLink(link){
  const m = String(link || '').match(/threads\.(?:com|net)\/@[^/]+\/post\/([A-Za-z0-9_-]+)/);
  return m ? `th_${m[1]}` : null;
}

export function sortTrials(items){
  const order = c => { const i = TRIAL_CATEGORIES.indexOf(c); return i === -1 ? 99 : i; };
  return items.slice().sort((a, b)=>
    (b.collectedAt || '').localeCompare(a.collectedAt || '')
    || (b.createdAt || '').localeCompare(a.createdAt || '')
    || order(a.category) - order(b.category));
}

/* 첫 9건 (2026-12-17 뮤즈가 스레드에서 수집). 실서버를 못 읽을 때만 보여준다. */
export const SEED_TRIALS = [
  ['아이폰스냅', '어레브스냅', '포트폴리오 무료 촬영, 서울·수도권', 'https://www.threads.com/@areve_snap/post/Dg9R-ujj-dU'],
  ['아이폰스냅', 'POEN 포엔스냅', '선착순 3명 무료, 2027년 예식', 'https://www.threads.com/@poen.snap/post/Dg7i1vnkvGS'],
  ['아이폰스냅', 'v_serara', '본식 아이폰스냅 무료체험단, 2/20 서울 예식', 'https://www.threads.com/@v_serara/post/Dg7isenk-xs'],
  ['아이폰스냅', 'aer.snap', '아이폰스냅 무료촬영, 서울/경기', 'https://www.threads.com/@aer.snap/post/DgyzlNUk1kC'],
  ['부케', '모넬리', '2027 부케 협찬 모집', 'https://www.threads.com/@by_monelly/post/DgrEDE6gLIN'],
  ['서브스냅', 'terr_snap', '무료 스냅 추가 모집, 12/26·27, 2월 가능', 'https://www.threads.com/@terr_snap/post/DguVNTqI1tu'],
  ['본식스냅', '포에버웨딩', '본식·서브 체험단 모집 (오래된 글, 마감 확인 필요)', 'https://www.threads.com/@foreverwedding_official/post/Dfv1-Vrk5Xy'],
  ['드레스스냅', 'by.mi_no', '드레스+스냅 무료 샘플커플 모집', 'https://www.threads.com/@by.mi_no/post/DgJUp8Vn3MD'],
  ['축가', '고이든', '무료 축가 선착순 5커플, 부울경', 'https://www.threads.com/@edn_singer/post/Dg48JiSn-pA'],
].map(([category, name, summary, link], i)=>({
  id: trialIdFromLink(link),
  category, name, summary, link,
  collectedAt: '2026-12-17',
  createdAt: `2026-12-17T07:${String(40 + i).padStart(2, '0')}:00.000Z`,
  addedBy: '뮤즈',
  source: 'threads',
}));
