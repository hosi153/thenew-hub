import test from 'node:test';
import assert from 'node:assert/strict';
import { hallFromSummary, kstDateTime, toBookings, render } from '../scripts/sync-maree-data.mjs';
import { MAREE_BOOKINGS } from '../web/src/features/maree/data.js';

test('마레 일정 제목 → 홀 이름', () => {
  assert.equal(hallFromSummary('🦀더뉴-르노브홀🦀'), '르노브홀');
  assert.equal(hallFromSummary('🦀더뉴-르노브홀가족 / 지인 사진 많이 🦀'), '르노브홀');
  assert.equal(hallFromSummary('🦀더뉴-제니스🦀'), '제니스홀');
  assert.equal(hallFromSummary('🦀더뉴-더뉴홀🦀'), '더뉴홀');
  assert.equal(hallFromSummary('🦀상록아트홀 - 그랜드볼룸🦀'), '상록아트홀 그랜드볼룸');
});

test('마레 시작 시각은 한국 시간으로', () => {
  assert.deepEqual(kstDateTime('2027-01-16T12:30:00+09:00'), { date: '2027-01-16', time: '12:30' });
  assert.deepEqual(kstDateTime('2027-01-16T03:30:00Z'), { date: '2027-01-16', time: '12:30' });
});

test('마레 데이터: 지난 일정 빼고, 공개 칸만 남김', () => {
  const { bookings } = toBookings([
    { start: '2026-12-26T12:10:00+09:00', summary: '🦀더뉴-제니스홀🦀', description: '비공개' },
    { start: '2027-01-10T14:50:00+09:00', summary: '🦀더뉴-제니스홀🦀', description: '비공개' },
  ], '2026-12-27');
  assert.deepEqual(bookings, [{ date: '2027-01-10', time: '14:50', hall: '제니스홀' }]);
  assert.ok(!render(bookings, '2026-12-27').includes('비공개'));
});

test('마레 공개 데이터에는 날짜·시간·홀만 있음', () => {
  for(const b of MAREE_BOOKINGS){
    assert.deepEqual(Object.keys(b).sort(), ['date', 'hall', 'time']);
    assert.match(b.date, /^\d{4}-\d{2}-\d{2}$/);
    assert.match(b.time, /^\d{2}:\d{2}$/);
    assert.ok(!/\d{3}-?\d{4}-?\d{4}|@/.test(b.hall));
  }
});
