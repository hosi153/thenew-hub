import { HALL_REVIEWS } from './data.js';

const HALLS = ['제니스홀', '더뉴홀', '르노브홀'];
const reviewState = { hall: '전체' };

/* 예식 날짜 표시: 2026-10-04 → 2026.10.04 / 정확한 날을 모르면 2026-10 → 2026.10 */
export function formatReviewDate(date){
  return String(date).replace(/-/g, '.');
}

function sortedReviews(){
  // 최신 예식일이 위로. 같은 날은 번호가 큰(나중에 모은) 글이 위로.
  return HALL_REVIEWS.slice().sort((a, b) => {
    const da = a.date.length === 7 ? a.date + '-99' : a.date;
    const db = b.date.length === 7 ? b.date + '-99' : b.date;
    return db.localeCompare(da) || b.id - a.id;
  });
}

function el(tag, className, text){
  const node = document.createElement(tag);
  if(className) node.className = className;
  if(text !== undefined) node.textContent = text;
  return node;
}

export function renderReviewList(hall){
  if(hall) reviewState.hall = hall;
  const chips = document.getElementById('reviewChips');
  const list = document.getElementById('reviewList');
  if(!chips || !list) return;

  chips.replaceChildren();
  ['전체', ...HALLS].forEach(name => {
    const count = name === '전체' ? HALL_REVIEWS.length : HALL_REVIEWS.filter(r => r.hall === name).length;
    const chip = el('button', 'chip' + (name === reviewState.hall ? ' active' : ''), `${name} ${count}`);
    chip.type = 'button';
    chip.dataset.action = 'review-filter';
    chip.dataset.hall = name;
    chips.appendChild(chip);
  });

  list.replaceChildren();
  sortedReviews()
    .filter(r => reviewState.hall === '전체' || r.hall === reviewState.hall)
    .forEach(r => {
      const card = el('div', 'card review-card');
      card.setAttribute('role', 'button');
      card.tabIndex = 0;
      card.dataset.action = 'review-detail';
      card.dataset.id = String(r.id);
      const head = el('div', 'review-head');
      head.appendChild(el('span', 'hall-badge', r.hall));
      head.appendChild(el('span', 'review-date', formatReviewDate(r.date) + ' 예식'));
      card.appendChild(head);
      card.appendChild(el('p', 'review-excerpt', r.text.replace(/\s+/g, ' ')));
      list.appendChild(card);
    });
}

/* 글 한 건 보기. 본문은 textContent + pre-wrap 으로 원문 그대로(줄바꿈 포함) 보여준다. */
export function showReviewDetail(id){
  const r = HALL_REVIEWS.find(x => String(x.id) === String(id));
  if(!r) return false;
  document.getElementById('reviewListView').style.display = 'none';
  const view = document.getElementById('reviewDetailView');
  view.style.display = 'block';
  document.getElementById('reviewDetailHall').textContent = r.hall;
  document.getElementById('reviewDetailDate').textContent = formatReviewDate(r.date) + ' 예식';
  document.getElementById('reviewDetailBody').textContent = r.text;
  return true;
}

export function hideReviewDetail(){
  const view = document.getElementById('reviewDetailView');
  if(view) view.style.display = 'none';
  const list = document.getElementById('reviewListView');
  if(list) list.style.display = 'block';
}
