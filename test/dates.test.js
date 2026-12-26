import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addDays, addMonths, classifyDueDate, daysBetween, endOfMonth, isOccurrence, isValidDate,
  medicineDaysLeft, medicineEndDate, nextDueDate, remainingPaymentTotal, todayLocal,
} from '../js/rules/dates.js';
import { createItem } from '../js/rules/items.js';

function series(repeat, count) {
  const dates = [repeat.anchorDate];
  while (dates.length < count) dates.push(nextDueDate(repeat, dates.at(-1)));
  return dates;
}

test('실제로 있는 날짜만 인정한다', () => {
  for (const date of ['2028-02-29', '2000-02-29', '2027-12-31']) assert.equal(isValidDate(date), true, date);
  for (const date of ['2027-02-29', '2100-02-29', '2027-04-31', '2027-13-01', '2027-1-1', '', null, 20270101]) {
    assert.equal(isValidDate(date), false, String(date));
  }
});

test('오늘은 UTC가 아니라 기기의 현지 날짜다', (t) => {
  const original = process.env.TZ;
  t.after(() => {
    if (original === undefined) delete process.env.TZ;
    else process.env.TZ = original;
  });
  const instant = new Date('2026-12-31T15:30:00Z');
  process.env.TZ = 'Asia/Seoul';
  assert.equal(todayLocal(instant), '2027-01-01');
  process.env.TZ = 'America/Los_Angeles';
  assert.equal(todayLocal(instant), '2026-12-31');
});

test('일 계산은 월말, 윤일, 연도와 서머타임을 넘는다', () => {
  assert.equal(addDays('2027-02-28', 1), '2027-03-01');
  assert.equal(addDays('2028-02-28', 1), '2028-02-29');
  assert.equal(addDays('2026-12-31', 1), '2027-01-01');
  assert.equal(daysBetween('2027-03-01', '2027-04-01'), 31);
  assert.equal(daysBetween('2027-01-01', '2026-12-31'), -1);
  assert.equal(addDays('9999-12-31', 1), null);
  assert.equal(addMonths('9999-12-31', 1), null);
});

test('매월 31일은 짧은 달에만 말일로 당겨진다', () => {
  assert.deepEqual(series({ kind: 'monthly', anchorDate: '2027-01-31' }, 5),
    ['2027-01-31', '2027-02-28', '2027-03-31', '2027-04-30', '2027-05-31']);
  assert.deepEqual(series({ kind: 'monthly', anchorDate: '2028-01-31' }, 3),
    ['2028-01-31', '2028-02-29', '2028-03-31']);
});

test('2월 29일 매년 일정은 평년에 28일, 윤년에 29일이다', () => {
  assert.deepEqual(series({ kind: 'yearly', anchorDate: '2028-02-29' }, 5),
    ['2028-02-29', '2029-02-28', '2030-02-28', '2031-02-28', '2032-02-29']);
});

test('매주와 N개월마다는 연도를 넘긴다', () => {
  assert.deepEqual(series({ kind: 'weekly', anchorDate: '2026-12-25' }, 3),
    ['2026-12-25', '2027-01-01', '2027-01-08']);
  assert.deepEqual(series({ kind: 'everyNMonths', months: 3, anchorDate: '2026-08-31' }, 4),
    ['2026-08-31', '2026-11-30', '2027-02-28', '2027-05-31']);
  assert.equal(nextDueDate({ kind: 'monthly', anchorDate: '2026-12-15' }, '2026-12-15'), '2027-01-15');
});

test('기한이 반복 회차에 속하는지 확인한다', () => {
  const repeat = { kind: 'monthly', anchorDate: '2027-01-31' };
  assert.equal(isOccurrence(repeat, '2027-02-28'), true);
  assert.equal(isOccurrence(repeat, '2027-03-28'), false);
  assert.equal(isOccurrence(repeat, '2026-12-31'), false);
  assert.equal(isOccurrence({ kind: 'weekly', anchorDate: '2027-01-01' }, '2027-01-09'), false);
});

test('약 소진일과 남은 일수는 첫날과 오늘을 포함한다', () => {
  assert.equal(medicineEndDate('2027-01-01', 1), '2027-01-01');
  assert.equal(medicineEndDate('2026-12-30', 5), '2027-01-03');
  const item = createItem({ type: 'medicine', medicineId: 'x', startDate: '2027-01-01', days: 10 });
  assert.equal(item.dueDate, '2027-01-10');
  assert.equal(medicineDaysLeft(item, '2027-01-01'), 10);
  assert.equal(medicineDaysLeft(item, '2027-01-10'), 1);
  assert.equal(medicineDaysLeft(item, '2027-01-11'), 0);
  assert.equal(medicineDaysLeft(item, '2026-12-25'), 10);
});

test('기한 구분의 경계', () => {
  const today = '2026-12-31';
  const expected = [[-1, 'overdue'], [0, 'today'], [1, 'within7'], [7, 'within7'],
    [8, 'within30'], [30, 'within30'], [31, 'later']];
  for (const [days, group] of expected) assert.equal(classifyDueDate(addDays(today, days), today), group, `${days}일`);
});

test('이번 달 남은 납부액은 밀린 금액을 포함하고 완료, 다음 달, 다른 종류를 뺀다', () => {
  const pay = (dueDate, amount) => createItem({ type: 'payment', title: '가짜 납부', dueDate, amount });
  const items = [
    pay('2026-12-20', 1), pay('2027-02-01', 10), pay('2027-02-28', 100), pay('2027-03-01', 1000),
    { ...pay('2027-02-10', 10000), completedAt: '2027-02-09' },
    pay('2027-02-15', undefined),
    createItem({ type: 'visit', title: '가짜 방문', clinicId: 'c', dueDate: '2027-02-15' }),
  ];
  assert.equal(endOfMonth('2028-02-10'), '2028-02-29');
  assert.equal(remainingPaymentTotal(items, '2027-02-10'), 111);
});
