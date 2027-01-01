// 달력에서 색을 달리할 날: 토요일, 일요일, 공휴일.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { restDay } from '../js/rules/holidays.js';

test('토요일, 일요일, 공휴일을 나누고 평일은 null이다', () => {
  const days = { '2027-01-01': 'holiday', '2027-01-02': 'saturday', '2027-01-03': 'sunday', '2027-01-04': null, '2026-12-25': 'holiday', '2026-12-24': null };
  for (const [date, kind] of Object.entries(days)) assert.equal(restDay(date), kind, date);
  // 공휴일이 토요일이면 휴일, 일요일이면 일요일이고 그 뒤의 대체공휴일은 휴일이다.
  assert.deepEqual(['2026-10-03', '2026-10-05', '2027-08-15', '2027-08-16', '2026-06-06'].map(restDay), ['holiday', 'holiday', 'sunday', 'holiday', 'holiday']);
});
