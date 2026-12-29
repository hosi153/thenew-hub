import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  DEFAULT_ORDER, defaultPlan, totalMinutes, startTimes, insertStep, moveStepTo, moveStep,
  removeStep, planToText, sanitizePlan, effectiveMinutes, timeVerdict, makeStep,
} from '../web/src/features/order/data.js';

test('기본 식순: 개회사 다음에 뮤지컬·성악 공연 3분', () => {
  assert.equal(DEFAULT_ORDER[0], 'opening');
  assert.equal(DEFAULT_ORDER[1], 'show');
  const p = defaultPlan();
  assert.equal(p.steps[0].title, '개회사');
  assert.equal(p.steps[1].title, '뮤지컬·성악 공연');
  assert.equal(p.steps[1].minutes, 3);
});

test('더뉴홀은 신부 입장에 1분(엘베 시간)이 더해진다', () => {
  const p = defaultPlan();
  const base = totalMinutes(p.steps, '제니스홀');
  assert.equal(totalMinutes(p.steps, '더뉴홀'), base + 1);
  assert.equal(totalMinutes(p.steps, '르노브홀'), base);
  const bride = p.steps.find(s => s.key === 'bride');
  assert.equal(effectiveMinutes(bride, '더뉴홀'), bride.minutes + 1);
  p.info.hall = '더뉴홀';
  assert.match(planToText(p), /더뉴홀 \+1분, 엘베 시간/);
});

test('식전영상은 맨 앞, 식중영상은 부모님 인사 앞에 들어간다', () => {
  let steps = defaultPlan().steps;
  steps = insertStep(steps, 'preVideo');
  assert.equal(steps[0].key, 'preVideo');
  steps = insertStep(steps, 'midVideo');
  const i = steps.findIndex(s => s.key === 'midVideo');
  assert.equal(steps[i + 1].key, 'greet');
  assert.equal(insertStep(steps, 'midVideo').length, steps.length, '같은 순서는 두 번 안 들어간다');
});

test('끌어서 옮기기·위아래·빼기', () => {
  const steps = defaultPlan().steps;
  const last = steps[steps.length - 1];
  const moved = moveStepTo(steps, last.id, 0);
  assert.equal(moved[0].id, last.id);
  assert.equal(moved.length, steps.length);
  assert.equal(moveStep(steps, steps[0].id, -1), steps);
  assert.equal(removeStep(steps, steps[0].id).length, steps.length - 1);
});

test('예식 시각을 넣으면 순서별 시작 시각이 나온다', () => {
  const steps = [makeStep('opening'), makeStep('show'), makeStep('bride')];
  assert.deepEqual(startTimes(steps, '11:30', ''), ['11:30', '11:31', '11:34']);
  assert.deepEqual(startTimes(steps, '', ''), ['', '', '']);
  assert.equal(timeVerdict(29, 30).ok, true);
  assert.equal(timeVerdict(31, 30).ok, false);
});

test('저장값이 깨져도 기본 식순으로 복구된다', () => {
  assert.equal(sanitizePlan(null).steps.length, DEFAULT_ORDER.length);
  const p = sanitizePlan({ steps:[{ title:'<b>x</b>', minutes:999, key:'zzz' }], info:{ hall:'다른홀' }, target:7 });
  assert.equal(p.steps[0].minutes, 20);
  assert.equal(p.steps[0].key, 'custom');
  assert.equal(p.info.hall, '');
  assert.equal(p.target, 30);
});

test('정보 모음에 식순 짜기 화면과 바로가기(#식순)가 있다', () => {
  const html = readFileSync(new URL('../web/index.html', import.meta.url), 'utf8');
  const main = readFileSync(new URL('../web/src/main.js', import.meta.url), 'utf8');
  assert.match(html, /<div class="subpage" id="sub-order" data-seq="8">/);
  assert.match(html, /data-subpage="order" data-seq="8"/);
  assert.match(html, /<option value="제니스홀">[\s\S]*<option value="르노브홀">[\s\S]*<option value="더뉴홀">/);
  assert.match(main, /'식순':'more\/8'/);
  assert.match(main, /if\(name==='order'\) openOrder\(\);/);
});
