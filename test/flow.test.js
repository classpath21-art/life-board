import test from 'node:test';
import assert from 'node:assert/strict';
import { buildFlow, flowPosition, inRange, medicineDay, monthStarts } from '../js/rules/flow.js';
import { createItem } from '../js/rules/items.js';

const today = '2026-12-26';
const clinics = [
  { id: 'a', name: '가짜 의원', sensitive: false }, { id: 'b', name: '둘째 의원', sensitive: true },
];
const visit = (id, clinicId, dueDate, extra = {}) => ({ ...createItem({ type: 'visit', clinicId, dueDate }, id), ...extra });
const medicine = (id, startDate, days, extra = {}) => ({ ...createItem({ type: 'medicine', medicineId: id, startDate, days }, id), ...extra });
const pay = (id, payeeId, dueDate, extra = {}) => ({ ...createItem({ type: 'payment', payeeId, dueDate }, id), ...extra });
const done = (date) => ({ completedAt: date });

test('미완료가 있는 약, 병원, 납부만 줄로 묶는다', () => {
  const items = [
    visit('v2', 'a', '2027-01-14'), visit('v1', 'a', '2026-11-14', done('2026-11-14')), visit('v3', 'a', '2027-02-01', { sensitive: true }),
    visit('v4', 'b', '2026-12-01'), medicine('m1', '2026-11-14', 61), medicine('m2', '2026-11-01', 5, done('2026-11-05')),
    pay('p1', '납부 가', '2026-12-31'), pay('p2', '납부 가', '2026-11-30', done('2026-12-01')), pay('p3', '납부 나', '2026-11-30', done('2026-11-30')),
  ];
  const before = structuredClone(items);
  const flow = buildFlow({ items, clinics, medicines: [], payees: [{ id: '납부 가', name: '납부 가' }, { id: '납부 나', name: '납부 나' }] }, today);
  assert.deepEqual(items, before);
  const shape = (rows) => rows.map((row) => [row.name, row.hidden, row.done.map((item) => item.id), row.pending.map((item) => item.id)]);
  assert.deepEqual(flow.medicines.map((item) => item.id), ['m1']);
  assert.deepEqual(shape(flow.visits), [
    ['둘째 의원', true, [], ['v4']], ['가짜 의원', false, ['v1'], ['v2']], ['가짜 의원', true, [], ['v3']],
  ]);
  assert.deepEqual(shape(flow.payments), [['납부 가', false, ['p2'], ['p1']]]);
  assert.deepEqual(flow.range, { start: '2026-11-14', end: '2027-02-01' });
});

test('범위는 앞뒤 14일보다 좁거나 3개월보다 넓지 않다', () => {
  assert.deepEqual(buildFlow({ items: [], clinics: [], medicines: [], payees: [] }, today).range, { start: '2026-12-12', end: '2027-01-09' });
  const wide = buildFlow({ items: [medicine('m', '2026-01-01', 900)], clinics: [], medicines: [], payees: [] }, today).range;
  assert.deepEqual(wide, { start: '2026-09-26', end: '2027-03-26' });
  assert.deepEqual([flowPosition(wide, '2026-01-01'), flowPosition(wide, '2028-01-01')], [0, 100]);
});

test('날짜를 가로 위치로 바꾸고 달의 첫날을 찾는다', () => {
  const range = { start: '2026-12-30', end: '2027-02-07' }; // 40일
  assert.deepEqual([flowPosition(range, '2026-12-30'), flowPosition(range, '2027-01-19'), flowPosition(range, '2027-02-07', 1)], [0, 50, 100]);
  assert.equal(flowPosition(range, '2026-12-30', 0.5), 1.25);
  assert.deepEqual(monthStarts(range), ['2027-01-01', '2027-02-01']);
  assert.deepEqual([inRange(range, '2026-12-29'), inRange(range, '2027-02-07')], [false, true]);
});

test('복용 며칠째인지 센다', () => {
  const day = (startDate, days) => medicineDay(medicine('m', startDate, days), today);
  assert.deepEqual([day('2026-11-14', 61), day(today, 5), day('2026-12-27', 5), day('2026-12-01', 5)], [43, 1, 0, 5]);
});
