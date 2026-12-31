import test from 'node:test';
import assert from 'node:assert/strict';
import { parseBackup } from '../js/rules/backup.js';
import { undoCompleteAndAdded, updateItem } from '../js/rules/changes.js';
import { completeItem, undoComplete } from '../js/rules/completion.js';
import { buildFlow } from '../js/rules/flow.js';
import { parseForm } from '../js/rules/form.js';
import { createItem, emptyData, upgradeData, validateData } from '../js/rules/items.js';
import { itemStatus } from '../js/rules/lists.js';
import { monthPayments, previousPayment } from '../js/rules/payments.js';

const payee = { id: 'p', name: '가짜 관리비', kindId: null, organization: null, method: null, varies: true, endDate: null, aliases: [], memo: '', sensitive: false };
const today = '2027-06-15';
const pay = (id, dueDate, amount, patch) => ({ ...createItem({ type: 'payment', payeeId: 'p', dueDate, amount }, id), ...patch });
const dataWith = (...items) => ({ ...emptyData(), payees: [payee], items });
const monthly = (patch) => createItem({ type: 'payment', payeeId: 'p', dueDate: '2027-05-31', amount: 1000, memo: '예시', repeat: { kind: 'monthly' }, ...patch }, 'a');

test('버전 10 납부에 건너뜀을 더하고 나머지는 그대로 둔다', () => {
  // 버전 10 형식 그대로의 데이터. 고치지 않는다.
  const { skipped, ...old } = pay('a', '2027-06-01', 10, { completedAt: '2027-06-02' });
  const before = { ...dataWith(old), schemaVersion: 10 };
  const data = upgradeData(before);
  assert.deepEqual(data, { ...before, schemaVersion: 26, items: [{ ...old, skipped: false }] });
  assert.equal(validateData(data), null);
  assert.deepEqual(parseBackup(JSON.stringify(before)).data, data);
  assert.equal('skipped' in before.items[0], false);
});

test('건너뜀은 끝낸 납부에만 있다', () => {
  assert.equal(typeof validateData(dataWith(pay('a', today, 1, { skipped: true }))), 'string');
  assert.equal(typeof validateData(dataWith(pay('a', today, 1, { skipped: 1 }))), 'string');
  assert.equal(validateData(dataWith(pay('a', today, 1, { skipped: true, completedAt: today }))), null);
});

test('완료하면 낸 금액과 낸 날을 남기고, 다음 납부는 낸 금액으로 원래 기한에서 만든다', () => {
  const before = dataWith(monthly());
  const { data } = completeItem(before, 'a', { today: '2027-06-03', createId: () => 'b', changes: { amount: 1500, memo: '고지서' } });
  assert.equal(validateData(data), null);
  const [paid, next] = data.items;
  assert.deepEqual([paid.amount, paid.memo, paid.completedAt, paid.dueDate], [1500, '고지서', '2027-06-03', '2027-05-31']);
  assert.deepEqual([next.amount, next.memo, next.completedAt, next.dueDate], [1500, '', null, '2027-06-30']);
  assert.deepEqual(undoCompleteAndAdded(data, 'a', null, before.items[0]).data, before);
  assert.equal(undoComplete(data, 'a').data.items[0].amount, 1500, '나중에 취소하면 고친 금액은 남는다');
});

test('건너뛰면 다음 납부는 이어지고 합계와 흐름에는 들어가지 않는다', () => {
  const before = dataWith(monthly());
  const { data } = completeItem(before, 'a', { today, createId: () => 'b', changes: { skipped: true } });
  assert.equal(validateData(data), null);
  assert.equal(itemStatus(data.items[0], today), 'skipped');
  assert.deepEqual([data.items[1].skipped, data.items[1].amount, data.items[1].dueDate], [false, 1000, '2027-06-30']);
  const may = monthPayments(data.items, '2027-05', today);
  assert.deepEqual([may.paid, may.left, may.missing, may.groups.skipped.length], [0, 0, 0, 1]);
  assert.deepEqual(buildFlow(data, today).payments[0].done, []);
  assert.deepEqual(undoComplete(data, 'a').data, before);
});

test('납부기한이 있는 달로 묶고 앞선 달의 안 낸 납부는 따로 알린다', () => {
  const items = [
    pay('late', '2027-05-20', 7), pay('paid', '2027-05-31', 20, { completedAt: '2027-06-02' }),
    pay('check', '2027-06-10', 100), pay('today', today, 1000), pay('soon', '2027-06-30', null),
    pay('done', '2027-06-01', 3, { completedAt: '2027-05-30' }), pay('skip', '2027-06-02', 9, { completedAt: today, skipped: true }),
    pay('next', '2027-07-01', 5),
  ];
  const june = monthPayments(items, '2027-06', today);
  const ids = (list) => list.map((item) => item.id);
  assert.deepEqual(Object.values(june.groups).map(ids), [['check'], ['today', 'soon'], ['done'], ['skip']]);
  assert.deepEqual([june.paid, june.left, june.missing, ids(june.earlier), june.earlierTotal], [3, 1100, 1, ['late'], 7]);
  assert.equal(monthPayments(items, '2027-05', today).paid, 20);
});

test('지난번 납부는 같은 대상을 앞서 낸 것 중 가장 늦은 것이고 건너뛴 것은 뺀다', () => {
  const items = [
    pay('1', '2027-03-31', 1, { completedAt: today }), pay('2', '2027-04-30', 2, { completedAt: today }),
    pay('3', '2027-05-31', 3, { completedAt: today, skipped: true }), pay('4', '2027-05-31', 4, { completedAt: today, payeeId: 'q' }), pay('5', '2027-06-30', 5),
  ];
  assert.equal(previousPayment(items, items[4]).id, '2');
  assert.equal(previousPayment(items, items[0]), null);
});

test('낸 날은 오늘까지만 고르고, 낸 납부를 고치면 함께 바뀐다', () => {
  const values = { type: 'payment', payeeId: 'p', dueDate: '2027-05-31', amount: '1,000', repeat: 'none', memo: '', sensitive: false };
  for (const paidDate of ['', '2027-02-30', '2027-06-16']) assert.deepEqual(Object.keys(parseForm({ ...values, paidDate }, today).errors), ['paidDate']);
  const { fields } = parseForm({ ...values, paidDate: '2027-06-01' }, today);
  const paid = pay('a', '2027-05-31', 1, { completedAt: today });
  const [changed] = updateItem(dataWith(paid), 'a', fields).data.items;
  assert.deepEqual([changed.completedAt, changed.amount, 'paidDate' in changed], ['2027-06-01', 1000, false]);
  const [skipped] = updateItem(dataWith({ ...paid, skipped: true }), 'a', parseForm(values, today).fields).data.items;
  assert.deepEqual([skipped.skipped, skipped.completedAt], [true, today]);
});
