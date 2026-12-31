import test from 'node:test';
import assert from 'node:assert/strict';
import { completeItem, undoComplete } from '../js/rules/completion.js';
import { forecastMonth, nextMonthOf } from '../js/rules/forecast.js';
import { createItem, emptyData, validateData } from '../js/rules/items.js';

const payee = (id, kindId, patch) => ({ id, name: `가짜 ${id}`, kindId, organization: null, method: null, varies: false, endDate: null, aliases: [], memo: '', sensitive: false, ...patch });
const pay = (id, payeeId, dueDate, amount, patch) => ({ ...createItem({ type: 'payment', payeeId, dueDate, amount }, id), completedAt: dueDate, ...patch });
const open = (id, payeeId, dueDate, amount, repeat = { kind: 'monthly' }) => createItem({ type: 'payment', payeeId, dueDate, amount, repeat }, id);
const dataWith = (items, payees = []) => {
  const data = {
    ...emptyData(),
    payKinds: [{ id: 'gas', category: 'housing', name: '가스비' }, { id: 'phone', category: 'telecom', name: '휴대폰' }],
    payees: [payee('g', 'gas', { varies: true }), payee('p', 'phone'), payee('s', 'phone', { sensitive: true }), payee('n', null), ...payees], items,
  };
  assert.equal(validateData(data), null);
  return data;
};
const rows = (data, month = '2027-01') => forecastMonth(data, month).kinds.map(({ key, total, count, bases }) => [key, total, count, bases.join()]);

test('다음 달을 구한다', () => {
  assert.equal(nextMonthOf('2026-12-31'), '2027-01');
  assert.equal(nextMonthOf('2027-01-31'), '2027-02');
});

test('아직 생기지 않은 다음 납부를 내는 주기로 짐작한다', () => {
  const data = dataWith([
    open('1', 'p', '2026-12-25', 30), open('2', 'g', '2026-10-31', 70), pay('3', 'g', '2026-01-31', 90), pay('4', 'g', '2026-09-30', 60),
    open('5', 'n', '2026-12-10', 5, { kind: 'everyNMonths', months: 2 }), open('6', 's', '2027-01-03', 8, null), open('7', 'n', '2026-12-30', 1, null),
  ]);
  assert.deepEqual(rows(data), [['kind-gas', 90, 1, 'lastYear'], ['kind-phone', 30, 1, 'entered'], ['hidden', 8, 1, 'entered']]);
  assert.deepEqual([forecastMonth(data, '2027-01').total, forecastMonth(data, '2027-01').count], [128, 3]);
  // 지난해 같은 달의 기록이 없으면 지난번에 낸 금액이다. 두 달마다 내는 것은 그 달에만 나온다.
  assert.deepEqual(rows(data, '2027-02'), [['kind-gas', 60, 1, 'last'], ['kind-phone', 30, 1, 'entered'], ['kind-', 5, 1, 'entered']]);
  assert.deepEqual(rows(dataWith([])), []);
});

test('매주 내는 납부는 그 달의 횟수만큼 세고, 납입 만기 뒤에는 없다', () => {
  assert.deepEqual(rows(dataWith([open('1', 'p', '2026-12-25', 10, { kind: 'weekly' })])), [['kind-phone', 50, 5, 'entered']]);
  assert.deepEqual(rows(dataWith([open('1', 'p', '2027-01-08', 10, { kind: 'weekly' })])), [['kind-phone', 40, 4, 'entered']]);
  const ends = (endDate) => rows(dataWith([open('1', 'e', '2026-12-25', 10)], [payee('e', 'phone', { endDate })]));
  assert.deepEqual([ends('2027-01-24').length, ends('2027-01-25').length], [0, 1]);
});

test('저절로 옮겨 적힌 금액은 짐작으로 바꾸고, 사용자가 고친 금액은 그대로 쓴다', () => {
  const before = dataWith([pay('0', 'g', '2026-01-31', 90), open('1', 'g', '2026-12-31', 70)]);
  const done = completeItem(before, '1', { today: '2026-12-31', createId: () => '2', changes: { amount: 75 } }).data;
  assert.deepEqual(rows(done), [['kind-gas', 90, 1, 'lastYear']]);
  assert.equal(forecastMonth(done, '2027-01').differs, true);
  const edited = { ...done, items: done.items.map((item) => (item.id === '2' ? { ...item, amount: 99 } : item)) };
  assert.deepEqual(rows(edited), [['kind-gas', 99, 1, 'entered']]);
  assert.equal(forecastMonth(edited, '2027-01').differs, false);
  // 앞의 완료를 취소해 둘 다 남아 있어도 한 번만 센다.
  const undone = undoComplete(edited, '1').data;
  assert.equal(undone.items.filter(({ completedAt }) => completedAt === null).length, 2);
  assert.equal(forecastMonth(undone, '2027-01').count, 1);
});

test('이미 냈거나 건너뛴 납부는 빼고, 금액을 모르면 수를 알린다', () => {
  const paid = dataWith([pay('1', 'p', '2027-01-05', 10), pay('2', 'p', '2027-01-06', 10, { skipped: true }), open('3', 'p', '2026-12-20', null)]);
  assert.deepEqual(rows(paid), [['kind-phone', 10, 1, 'last']]);
  const unknown = forecastMonth(dataWith([open('1', 'g', '2026-12-20', null)]), '2027-01');
  assert.deepEqual([unknown.total, unknown.count, unknown.missing, unknown.kinds[0].bases], [0, 1, 1, ['none']]);
  // 낸 기록이 없으면 적어 둔 예상 금액을 쓴다.
  assert.deepEqual(rows(dataWith([open('1', 'g', '2026-12-20', 70)])), [['kind-gas', 70, 1, 'entered']]);
});
