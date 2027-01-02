import test from 'node:test';
import assert from 'node:assert/strict';
import { createItem, emptyData, validateData } from '../js/rules/items.js';
import { recentItems } from '../js/rules/lists.js';
import { addPastPayments, parsePastPayments, pastMonths, removePastPayments, shareMonths } from '../js/rules/pastpayments.js';
import { nextPayment } from '../js/rules/payees.js';
import { yearPayments } from '../js/rules/paystats.js';

const today = '2027-04-10';
const payee = (id) => ({ id, name: `가짜 ${id}`, kindId: null, organization: null, method: null, varies: true, endDate: null, aliases: [], memo: '', sensitive: false });
const pay = (id, payeeId, dueDate, patch) => ({ ...createItem({ type: 'payment', payeeId, dueDate, amount: 500, repeat: { kind: 'monthly' } }, id), ...patch });
const data = { ...emptyData(), payees: [payee('a'), payee('b')], items: [pay('1', 'a', '2027-03-31'), pay('2', 'b', '2027-01-05', { completedAt: '2027-01-05' })] };

test('오늘이 있는 달까지 줄을 만들고 평소의 납부기한과 이미 있는 납부를 알려준다', () => {
  assert.deepEqual(pastMonths(data, 'a', '2027', today).map(({ month, day, items }) => [month, day, items.length]),
    [['2027-01', '31', 0], ['2027-02', '28', 0], ['2027-03', '31', 1], ['2027-04', '30', 0]]);
  assert.equal(pastMonths(data, 'a', '2026', today).length, 12);
  assert.equal(pastMonths(data, 'b', '2026', today)[1].day, '5');
  assert.equal(pastMonths({ ...data, items: [] }, 'a', '2028', '2028-02-01')[1].day, '29');
  assert.deepEqual(pastMonths(data, 'a', '2028', today), []);
});

test('금액을 비운 달은 빼고, 잘못된 달마다 설명한다', () => {
  const row = (month, day, amount) => ({ month, day, amount });
  assert.deepEqual(parsePastPayments([row('2027-01', '5', '1,234원'), row('2027-02', '', ' '), row('2027-03', '31', '0')], today).entries,
    [{ dueDate: '2027-01-05', amount: 1234 }, { dueDate: '2027-03-31', amount: 0 }]);
  const { ok, errors } = parsePastPayments([row('2027-01', '5', '1'), row('2027-02', '30', '1'), row('2027-03', '', '삼만'), row('2027-04', '11', '1')], today);
  assert.equal(ok, false);
  assert.deepEqual(Object.entries(errors).map(([month, found]) => [month, Object.keys(found)]), [['2027-02', ['day']], ['2027-03', ['amount', 'day']], ['2027-04', ['day']]]);
});

test('기한에 낸 납부로 한꺼번에 넣고 다음 납부와 최근 등록은 그대로 둔다', () => {
  const before = structuredClone(data);
  let count = 0;
  const entries = [{ dueDate: '2027-01-31', amount: 100 }, { dueDate: '2026-12-31', amount: 200 }];
  const result = addPastPayments(data, 'a', entries, () => `new-${count += 1}`);
  assert.deepEqual(data, before);
  assert.equal(validateData(result.data), null);
  assert.equal(result.data.items.length, 4);
  assert.deepEqual(result.added.map((item) => [item.id, item.dueDate, item.completedAt, item.amount, item.repeat, item.nextId, item.skipped]),
    [['new-1', '2027-01-31', '2027-01-31', 100, null, null, false], ['new-2', '2026-12-31', '2026-12-31', 200, null, null, false]]);
  assert.equal(nextPayment(result.data.items, 'a').id, '1');
  assert.deepEqual(recentItems(result.data.items, 'payment').map((item) => item.id), ['2', '1']);
  assert.equal(yearPayments(result.data.items, '2027').paid, 600);
  assert.deepEqual(removePastPayments(result.data, result.added), { ok: true, data, kept: 0 });
});

test('되돌릴 때 그 사이에 고친 납부는 남긴다', () => {
  const result = addPastPayments(data, 'a', [{ dueDate: '2027-01-31', amount: 1 }, { dueDate: '2027-02-28', amount: 2 }]);
  const edited = { ...result.data, items: result.data.items.map((item) => (item.amount === 2 ? { ...item, amount: 3 } : item)) };
  const undone = removePastPayments(edited, result.added);
  assert.deepEqual([undone.kept, undone.data.items.length], [1, 3]);
});

test('이미 납부가 있는 달이나 없는 대상이면 하나도 넣지 않는다', () => {
  const code = (id, ...dates) => addPastPayments(data, id, dates.map((dueDate) => ({ dueDate, amount: 1 }))).error?.code;
  assert.equal(code('a', '2027-02-01', '2027-03-01'), 'duplicate-month');
  assert.equal(code('a', '2027-02-01', '2027-02-02'), 'duplicate-month');
  assert.equal(code('b', '2027-03-01'), undefined);
  assert.equal(code('x', '2027-02-01'), 'not-found');
});

test('붙여넣은 것을 달마다 나누되, 한 달에 둘이면 더하거나 고르지 않고 묻는다', () => {
  const empty = { isSaved: false, isClosed: false, amount: null, date: undefined, ask: null };
  const found = (date, amount) => ({ date, amount });
  const share = (records, slots = {}) => {
    const { fills, asks, ...counts } = shareMonths(records, (month) => ({ ...empty, ...slots[month] }));
    return [fills.map(({ date, amount }) => `${date} ${amount}`), asks.map((own) => own.map(({ date, amount }) => `${date} ${amount}`)), Object.entries(counts).filter(([, count]) => count > 0).flat()];
  };
  assert.deepEqual(share([found('2026-11-25', 300), found('2026-12-24', 400), found('2026-10-25', null)]), [['2026-12-24 400', '2026-11-25 300'], [], ['blank', 1]]);
  assert.deepEqual(share([found('2026-12-31', 400), found('2026-12-01', 300)]), [[], [['2026-12-01 300', '2026-12-31 400']], []]);
  // 앞에서 붙여넣어 채운 달에 다른 날이 오면 묻고, 같은 날이면 그대로 둔다. 직접 적은 달은 건드리지 않는다.
  const filled = { '2026-12': { amount: 400, date: '2026-12-31' } };
  assert.deepEqual(share([found('2026-12-01', 300)], filled), [[], [['2026-12-01 300', '2026-12-31 400']], []]);
  assert.deepEqual(share([found('2026-12-31', 400)], filled), [[], [], ['repeated', 1]]);
  assert.deepEqual(share([found('2026-12-31', 400)], { '2026-12': { amount: 500 } }), [[], [], ['kept', 1]]);
  assert.deepEqual(share([found('2026-12-10', 9)], { '2026-12': { ask: [found('2026-12-01', 300), found('2026-12-31', 400)] } })[1], [['2026-12-01 300', '2026-12-10 9', '2026-12-31 400']]);
  assert.deepEqual(share([found('2026-12-31', 1), found('2026-11-30', 2)], { '2026-12': { isSaved: true }, '2026-11': { isClosed: true } }), [[], [], ['saved', 1, 'closed', 1]]);
});
