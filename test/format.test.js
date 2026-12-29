import assert from 'node:assert/strict';
import { test } from 'node:test';
import { formatLaterMonth } from '../js/ui/format.js';

test('이번 달과 지난 날짜에는 달을 붙이지 않는다', () => {
  assert.equal(formatLaterMonth('2026-12-30', '2026-12-30'), null);
  assert.equal(formatLaterMonth('2026-12-31', '2026-12-30'), null);
  assert.equal(formatLaterMonth('2026-11-30', '2026-12-01'), null);
  assert.equal(formatLaterMonth('2026-12-31', '2027-01-01'), null);
});

test('다음 달은 하루 뒤여도 달 이름과 함께 알린다', () => {
  assert.equal(formatLaterMonth('2027-01-01', '2026-12-31'), '다음 달(1월)');
  assert.equal(formatLaterMonth('2027-01-31', '2026-12-01'), '다음 달(1월)');
  assert.equal(formatLaterMonth('2027-02-28', '2027-01-31'), '다음 달(2월)');
});

test('다다음 달부터는 달 이름만, 아주 멀면 연도도 쓴다', () => {
  assert.equal(formatLaterMonth('2027-02-10', '2026-12-30'), '2월');
  assert.equal(formatLaterMonth('2027-12-10', '2026-12-30'), '2027년 12월');
  assert.equal(formatLaterMonth('2028-01-10', '2026-12-30'), '2028년 1월');
});
