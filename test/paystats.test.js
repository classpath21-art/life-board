import test from 'node:test';
import assert from 'node:assert/strict';
import { createItem, emptyData, validateData } from '../js/rules/items.js';
import { paidByCategory, yearPayments } from '../js/rules/paystats.js';
import { parseForm } from '../js/rules/form.js';
import { formatShortMoney, groupDigits } from '../js/ui/format.js';

const payee = (id, kindId, patch) => ({ id, name: `가짜 ${id}`, kindId, organization: null, method: null, varies: false, endDate: null, memo: '', sensitive: false, ...patch });
const pay = (id, payeeId, dueDate, amount, patch) => ({ ...createItem({ type: 'payment', payeeId, dueDate, amount }, id), completedAt: dueDate, ...patch });

const data = {
  ...emptyData(),
  payKinds: [{ id: 'gas', category: 'housing', name: '가스비' }, { id: 'care', category: 'housing', name: '관리비' }, { id: 'car', category: 'insurance', name: '자동차보험' }],
  payees: [payee('a', 'gas'), payee('b', 'gas'), payee('c', 'care'), payee('d', 'car'), payee('e', null), payee('s', 'care', { sensitive: true })],
  items: [
    pay('1', 'a', '2027-01-31', 100), pay('2', 'a', '2027-03-01', 200), pay('3', 'b', '2027-01-05', 1000),
    pay('4', 'c', '2027-01-10', 50, { completedAt: '2028-01-02' }), pay('5', 'd', '2027-12-31', 5000), pay('6', 'e', '2027-02-01', 7),
    pay('7', 's', '2027-01-01', 30), pay('8', 'a', '2027-04-01', 99, { skipped: true }), pay('9', 'c', '2027-03-10', 60, { completedAt: null }),
    pay('10', 'a', '2026-12-31', 9), pay('11', 'c', '2027-05-10', null), pay('12', 'c', '2027-06-10', 40, { sensitive: true }),
  ],
};

test('한 해의 낸 돈과 남은 돈을 납부기한의 달로 나눈다', () => {
  assert.equal(validateData(data), null);
  const year = yearPayments(data.items, '2027');
  assert.deepEqual(year.months.map(({ paid }) => paid), [1180, 7, 200, 0, 0, 40, 0, 0, 0, 0, 0, 5000]);
  assert.deepEqual(year.months.map(({ left }) => left).filter(Boolean), [60]);
  assert.equal(year.months[2].month, '2027-03');
  assert.deepEqual([year.paid, year.left, year.paidMonths, year.average, year.missing, year.count], [6427, 60, 5, 1285, 1, 10]);
  assert.deepEqual([yearPayments([], '2027').average, yearPayments([], '2027').count], [0, 0]);
});

test('낸 돈을 분류, 종류, 납부 대상으로 묶어 많이 낸 순서로 보여준다', () => {
  const groups = paidByCategory(data, '2027');
  assert.deepEqual(groups.map(({ category, total }) => [category, total]), [['insurance', 5000], ['housing', 1420], [null, 7]]);
  assert.equal(groups.reduce((sum, { total }) => sum + total, 0), yearPayments(data.items, '2027').paid);
  const housing = groups[1].kinds;
  assert.deepEqual(housing.map(({ kind, hidden, total }) => [kind?.name ?? null, hidden, total]), [['가스비', false, 1300], [null, true, 70], ['관리비', false, 50]]);
  assert.deepEqual(housing[0].payees.map(({ payee: { id }, total, items }) => [id, total, items.map((item) => item.id)]), [['b', 1000, ['3']], ['a', 300, ['2', '1']]]);
  assert.deepEqual([groups[2].kinds[0].kind, groups[2].kinds[0].hidden], [null, false]);
});

test('이름을 숨긴 납부는 종류와 대상을 알려주지 않는다', () => {
  const [hidden] = paidByCategory(data, '2027').find(({ category }) => category === 'housing').kinds.filter((kind) => kind.hidden);
  assert.equal(hidden.payees.length, 1);
  assert.equal(hidden.payees[0].payee, null);
  assert.deepEqual(hidden.payees[0].items.map((item) => item.id), ['12', '7']);
});

test('한 달만도 묶는다', () => {
  assert.deepEqual(paidByCategory(data, '2027-01').map(({ category, total }) => [category, total]), [['housing', 1180]]);
  assert.deepEqual(paidByCategory(data, '2027-09'), []);
});

test('금액에 천 단위 쉼표를 넣고 그대로 저장할 수 있다', () => {
  const cases = { '': '', 0: '0', 999: '999', 1000: '1,000', 250950: '250,950', '1234567': '1,234,567', '12,34': '1,234', '0012': '12', 삼만: '삼만', '1000원': '1000원', '-1': '-1' };
  for (const [text, shown] of Object.entries(cases)) assert.equal(groupDigits(text), shown);
  const parsed = parseForm({ type: 'payment', payeeId: 'p', dueDate: '2027-01-01', amount: groupDigits(250950), repeat: 'none', memo: '', sensitive: false });
  assert.equal(parsed.fields.amount, 250950);
  assert.deepEqual([9999, 10000, 1012000, 123456789].map(formatShortMoney), ['9,999원', '1만', '101.2만', '12,345.7만']);
});
