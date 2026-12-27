import { MAREE_BOOKINGS, MAREE_UPDATED_AT } from './data.js';

/* 마레스냅 예약 달력: 예약이 있는 날에는 촬영 시작 시간과 홀 이름만 보여 준다. */
const DOW = ['일','월','화','수','목','금','토'];
const HOUSE_HALLS = ['제니스홀', '더뉴홀', '르노브홀'];

function pad(n){ return String(n).padStart(2, '0'); }
function ymd(date){ return `${date.getFullYear()}-${pad(date.getMonth()+1)}-${pad(date.getDate())}`; }

/* 달력 칸에 들어갈 짧은 홀 이름: 더뉴 홀은 '홀'을 떼고, 외부 홀은 예식장 이름까지만 */
export function shortHallName(hall){
  const name = String(hall || '').trim();
  if(HOUSE_HALLS.includes(name)) return name.replace(/홀$/, '');
  return name.split(/\s+/)[0];
}

export function mareeBookingsByDate(bookings = MAREE_BOOKINGS){
  const byDate = {};
  bookings.forEach(b => { (byDate[b.date] = byDate[b.date] || []).push(b); });
  Object.values(byDate).forEach(list => list.sort((a, b) => a.time.localeCompare(b.time)));
  return byDate;
}

function el(tag, className, text){
  const node = document.createElement(tag);
  if(className) node.className = className;
  if(text !== undefined) node.textContent = text;
  return node;
}

function monthStart(date){ return new Date(date.getFullYear(), date.getMonth(), 1); }

/* 달력 하나 = .maree-cal 상자 하나. 정보 모음과 제휴업체 마레 화면에 같은 달력이 들어간다. */
function q(root, cls){ return root.querySelector('.' + cls); }

function renderInto(root){
  const grid = q(root, 'maree-grid');
  const title = q(root, 'maree-title');
  if(!grid || !title) return;
  const today = new Date();
  if(!root._mareeCursor) root._mareeCursor = monthStart(today);
  const cursor = root._mareeCursor;
  const year = cursor.getFullYear(), month = cursor.getMonth();
  title.textContent = `${year}년 ${month+1}월`;
  const prev = root.querySelector('[data-action="maree-month"][data-diff="-1"]');
  if(prev) prev.disabled = cursor <= monthStart(today);

  const byDate = mareeBookingsByDate();
  const todayKey = ymd(today);
  grid.replaceChildren();
  DOW.forEach((d, i) => grid.appendChild(el('div', 'cal-dow' + (i === 0 ? ' sun' : i === 6 ? ' sat' : ''), d)));
  const firstDow = new Date(year, month, 1).getDay();
  for(let i = 0; i < firstDow; i++) grid.appendChild(el('div', 'maree-cell empty'));
  const daysInMonth = new Date(year, month+1, 0).getDate();
  const monthRows = [];
  for(let day = 1; day <= daysInMonth; day++){
    const date = new Date(year, month, day);
    const key = ymd(date);
    const items = key >= todayKey ? (byDate[key] || []) : [];
    const cell = el('div', ['maree-cell',
      key === todayKey ? 'today' : '',
      key < todayKey ? 'past' : '',
      items.length ? 'booked' : ''].filter(Boolean).join(' '));
    cell.appendChild(el('span', 'maree-day', String(day)));
    items.forEach(b => {
      const slot = el('span', 'maree-slot');
      slot.appendChild(el('span', 'maree-time', b.time));
      slot.appendChild(el('span', 'maree-hall' + (HOUSE_HALLS.includes(b.hall) ? '' : ' outside'), shortHallName(b.hall)));
      cell.appendChild(slot);
      monthRows.push({ ...b, day: date });
    });
    if(items.length) cell.setAttribute('aria-label', `${month+1}월 ${day}일 ` + items.map(b => `${b.time} ${b.hall}`).join(', ') + ' 예약 있음');
    grid.appendChild(cell);
  }

  const list = q(root, 'maree-list');
  if(list){
    list.replaceChildren();
    if(!monthRows.length){
      list.appendChild(el('p', 'muted', '이 달에는 남은 예약이 없어요.'));
    }else{
      monthRows.forEach(r => {
        const row = el('div', 'cal-day-row maree-row');
        row.appendChild(el('span', 'maree-row-date', `${r.day.getMonth()+1}/${r.day.getDate()} (${DOW[r.day.getDay()]})`));
        row.appendChild(el('span', 'time', r.time));
        row.appendChild(el('span', 'code', r.hall));
        list.appendChild(row);
      });
    }
  }
  const updated = q(root, 'maree-updated');
  if(updated) updated.textContent = `${MAREE_UPDATED_AT.replace(/-/g, '.')} 업데이트`;
}

/* within: 이 요소 안의 달력만 그린다. 없으면 화면의 모든 마레 달력 */
export function renderMareeCalendar(within){
  const scope = within || document;
  scope.querySelectorAll('.maree-cal').forEach(renderInto);
}

/* 달력 머리의 ‹ › 버튼: 버튼이 속한 달력만 넘긴다 */
export function mareeShiftMonth(button, diff){
  const root = button && button.closest('.maree-cal');
  if(!root) return;
  const today = monthStart(new Date());
  const base = root._mareeCursor || today;
  let next = new Date(base.getFullYear(), base.getMonth() + diff, 1);
  if(next < today) next = today;
  root._mareeCursor = next;
  renderInto(root);
}
