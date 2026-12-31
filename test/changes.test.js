import test from 'node:test';
import assert from 'node:assert/strict';
import { findPending, mergeFields, updateItem } from '../js/rules/changes.js';
import { createItem, emptyData, validateData } from '../js/rules/items.js';

const today = '2026-12-28';
const clinic = (id) => ({ id, name: `가짜 의원 ${id}`, phone: null, address: null, aliases: [], memo: '', sensitive: false });
const payee = { id: 'p', name: '가짜 관리비', kindId: null, organization: null, method: null, varies: true, endDate: null, aliases: [], memo: '', sensitive: false };
const pay = (id, dueDate, patch = {}) => createItem({ type: 'payment', payeeId: 'p', dueDate, amount: 80000, repeat: { kind: 'monthly' }, ...patch }, id);
const visit = (id, dueDate, patch = {}) => createItem({ type: 'visit', clinicId: 'a', dueDate, ...patch }, id);
const dataWith = (...items) => ({ ...emptyData(), clinics: [clinic('a'), clinic('b')], payees: [payee, { ...payee, id: 'q' }], items });

test('같은 납부 대상의 미완료 납부 중 날짜가 가장 가까운 것을 찾는다', () => {
  const done = { ...pay('1', '2027-01-24'), completedAt: today };
  const data = dataWith(done, pay('2', '2027-03-28'), pay('3', '2027-01-28'), pay('4', '2027-01-25', { payeeId: 'q' }), visit('5', '2027-01-25'));
  assert.equal(findPending(data, pay('n', '2027-01-25'), today).id, '3');
  assert.equal(findPending(data, pay('n', '2026-12-01'), today).id, '3');
  assert.equal(findPending(dataWith(done), pay('n', '2027-01-25'), today), null);
});

test('오늘이나 지난 방문을 등록할 때는 날짜가 같은 방문만 겹친 것으로 본다', () => {
  const data = dataWith(visit('1', '2027-02-10'), visit('2', '2026-12-20'));
  assert.equal(findPending(data, visit('n', '2027-01-05'), today).id, '2');
  assert.equal(findPending(data, visit('n', '2027-01-20'), today).id, '1');
  assert.equal(findPending(data, visit('n', today), today), null);
  assert.equal(findPending(data, visit('n', '2026-12-20'), today).id, '2');
  assert.equal(findPending(data, visit('n', '2027-01-05', { clinicId: 'b' }), today), null);
  assert.equal(findPending(data, createItem({ type: 'medicine', clinicId: 'a', startDate: today, days: 3 }), today), null);
});

test('이미 있는 납부를 고치면 적은 것만 바뀌고 내는 주기와 비운 칸은 그대로다', () => {
  const existing = pay('1', '2027-01-28', { memo: '원래 메모', repeat: { kind: 'everyNMonths', months: 2, anchorDate: '2026-11-28' } });
  const data = dataWith(existing);
  const save = (item) => updateItem(data, '1', mergeFields(existing, item)).data;
  const changed = save(pay('n', '2027-01-25', { amount: 91000, memo: '새 메모' }));
  assert.equal(validateData(changed), null);
  assert.deepEqual(changed.items, [{ ...existing, dueDate: '2027-01-25', amount: 91000, memo: '원래 메모\n새 메모', repeat: { kind: 'everyNMonths', months: 2, anchorDate: '2027-01-25' } }]);
  // 날짜가 같으면 기준일을 지키고, 금액을 비우면 예상 금액을 지킨다.
  assert.deepEqual(save(pay('n', '2027-01-28', { amount: null })).items, [existing]);
});

test('이미 있는 방문을 고치면 말한 반복은 바꾸고 비운 시간과 목적은 지킨다', () => {
  const existing = visit('1', '2027-01-20', { time: '10:00', title: '가짜 상담', sensitive: true });
  const [changed] = updateItem(dataWith(existing), '1', mergeFields(existing, visit('n', '2027-01-05', { repeat: { kind: 'everyNMonths', months: 2 } }))).data.items;
  assert.deepEqual(changed, { ...existing, dueDate: '2027-01-05', repeat: { kind: 'everyNMonths', months: 2, anchorDate: '2027-01-05' } });
});
