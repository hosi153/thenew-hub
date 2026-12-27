#!/usr/bin/env node
/* 마레스냅 예약 달력 데이터 갱신
 *
 * 사용법: node scripts/sync-maree-data.mjs <events.json> [YYYY-MM-DD 기준일]
 *   events.json: 구글 캘린더 "🦀대게스냅🦀" 일정 배열. 항목마다 아래 두 칸만 있으면 된다.
 *     { "start": "2027-01-16T12:30:00+09:00", "summary": "🦀더뉴-르노브홀🦀" }
 *   (description·이름·연락처는 넣지 말 것. 넣어도 이 스크립트는 읽지 않는다.)
 *
 * 하는 일: 기준일(기본 오늘, 한국 시간) 이후 일정만 골라 날짜·시작 시간·홀 이름으로 바꿔
 * web/src/features/maree/data.js 를 통째로 다시 쓴다. 바뀐 게 없으면 파일을 건드리지 않는다.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'web/src/features/maree/data.js');

function kstToday(){
  const now = new Date(Date.now() + 9 * 3600 * 1000);
  return now.toISOString().slice(0, 10);
}

/* 일정 제목 → 공개용 홀 이름 */
export function hallFromSummary(summary){
  const s = String(summary || '').replace(/🦀/g, '').trim();
  if(/더뉴/.test(s)){
    if(/제니스/.test(s)) return '제니스홀';
    if(/르노브/.test(s)) return '르노브홀';
    if(/더뉴\s*-\s*더뉴|더뉴홀/.test(s)) return '더뉴홀';
    return null;
  }
  const name = s.replace(/\s*[-–·]\s*/g, ' ').replace(/\s+/g, ' ').trim();
  return name || null;
}

/* 시작 시각(오프셋 포함) → 한국 시간 날짜·시각 */
export function kstDateTime(start){
  const d = new Date(start);
  if(Number.isNaN(d.getTime())) return null;
  const k = new Date(d.getTime() + 9 * 3600 * 1000).toISOString();
  return { date: k.slice(0, 10), time: k.slice(11, 16) };
}

export function toBookings(events, today){
  const out = [], skipped = [];
  for(const ev of events){
    const dt = kstDateTime(ev.start);
    const hall = hallFromSummary(ev.summary);
    if(!dt || !hall){ skipped.push(ev.start || '(시작 없음)'); continue; }
    if(dt.date < today) continue;
    out.push({ date: dt.date, time: dt.time, hall });
  }
  out.sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
  return { bookings: out, skipped };
}

export function render(bookings, updatedAt){
  const q = s => "'" + String(s).replace(/\\/g, '\\\\').replace(/'/g, "\\'") + "'";
  return `/* 마레스냅 촬영 예약 (공개용)
 * 원본: 구글 캘린더 "🦀대게스냅🦀"의 확정 일정.
 * 공개 사이트라서 날짜·촬영 시작 시간·홀 이름만 옮겨 둔다 — 이름·연락처·요청사항은 넣지 않는다.
 * hall: 더뉴컨벤션 홀은 '제니스홀'·'더뉴홀'·'르노브홀', 외부 예식장은 그 예식장의 홀 이름 그대로.
 * 갱신: node scripts/sync-maree-data.mjs <events.json> 로 다시 만든 뒤 main에 올리면 배포된다.
 */
export const MAREE_UPDATED_AT = ${q(updatedAt)};

export const MAREE_BOOKINGS = [
${bookings.map(b => `  { date: ${q(b.date)}, time: ${q(b.time)}, hall: ${q(b.hall)} },`).join('\n')}
];
`;
}

function main(){
  const [file, todayArg] = process.argv.slice(2);
  if(!file){ console.error('사용법: node scripts/sync-maree-data.mjs <events.json> [YYYY-MM-DD]'); process.exit(2); }
  const events = JSON.parse(fs.readFileSync(file, 'utf8'));
  if(!Array.isArray(events)) throw new Error('events.json은 배열이어야 해요');
  const today = todayArg || kstToday();
  const { bookings, skipped } = toBookings(events, today);
  const prev = fs.existsSync(OUT) ? fs.readFileSync(OUT, 'utf8') : '';
  const strip = s => s.replace(/MAREE_UPDATED_AT = '[^']*'/, '');
  const next = render(bookings, today);
  if(strip(prev) === strip(next)){
    console.log(`변경 없음 (${bookings.length}건)`);
  }else{
    fs.writeFileSync(OUT, next);
    console.log(`갱신함: ${bookings.length}건, 기준일 ${today}`);
  }
  if(skipped.length) console.log(`홀을 알 수 없어 뺀 일정 ${skipped.length}건: ${skipped.join(', ')}`);
}

if(process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
