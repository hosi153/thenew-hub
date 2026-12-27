import { MAREE_BOOKINGS, MAREE_UPDATED_AT } from './data.js';

/* 마레스냅 예약 달력: 예약이 있는 날에는 촬영 시작 시간만 보여 준다. */
const DOW = ['일','월','화','수','목','금','토'];
const mareeState = { cursor: null };

function pad(n){ return String(n).padStart(2, '0'); }
function ymd(date){ return `${date.getFullYear()}-${pad(date.getMonth()+1)}-${pad(date.getDate())}`; }

export function mareeTimesByDate(bookings = MAREE_BOOKINGS){
  const byDate = {};
  bookings.forEach(b => { (byDate[b.date] = byDate[b.date] || []).push(b.time); });
  Object.values(byDate).forEach(list => list.sort());
  return byDate;
}

function el(tag, className, text){
  const node = document.createElement(tag);
  if(className) node.className = className;
  if(text !== undefined) node.textContent = text;
  return node;
}

function monthStart(date){ return new Date(date.getFullYear(), date.getMonth(), 1); }

export function renderMareeCalendar(){
  const grid = document.getElementById('mareeGrid');
  const title = document.getElementById('mareeTitle');
  if(!grid || !title) return;
  const today = new Date();
  if(!mareeState.cursor) mareeState.cursor = monthStart(today);
  const cursor = mareeState.cursor;
  const year = cursor.getFullYear(), month = cursor.getMonth();
  title.textContent = `${year}년 ${month+1}월`;
  const prev = document.getElementById('mareePrev');
  if(prev) prev.disabled = cursor <= monthStart(today);

  const byDate = mareeTimesByDate();
  const todayKey = ymd(today);
  grid.replaceChildren();
  DOW.forEach((d, i) => grid.appendChild(el('div', 'cal-dow' + (i === 0 ? ' sun' : i === 6 ? ' sat' : ''), d)));
  const firstDow = new Date(year, month, 1).getDay();
  for(let i = 0; i < firstDow; i++) grid.appendChild(el('div', 'maree-cell empty'));
  const daysInMonth = new Date(year, month+1, 0).getDate();
  for(let day = 1; day <= daysInMonth; day++){
    const date = new Date(year, month, day);
    const key = ymd(date);
    const dow = date.getDay();
    const times = key >= todayKey ? (byDate[key] || []) : [];
    const cell = el('div', ['maree-cell',
      key === todayKey ? 'today' : '',
      key < todayKey ? 'past' : '',
      times.length ? 'booked' : '',
      dow === 0 ? 'sun' : dow === 6 ? 'sat' : ''].filter(Boolean).join(' '));
    cell.appendChild(el('span', 'maree-day', String(day)));
    times.forEach(t => cell.appendChild(el('span', 'maree-time', t)));
    if(times.length) cell.setAttribute('aria-label', `${month+1}월 ${day}일 ${times.join(', ')} 예약 있음`);
    grid.appendChild(cell);
  }
  const updated = document.getElementById('mareeUpdated');
  if(updated) updated.textContent = `${MAREE_UPDATED_AT.replace(/-/g, '.')} 기준`;
}

export function mareeShiftMonth(diff){
  const today = monthStart(new Date());
  const base = mareeState.cursor || today;
  let next = new Date(base.getFullYear(), base.getMonth() + diff, 1);
  if(next < today) next = today;
  mareeState.cursor = next;
  renderMareeCalendar();
}
