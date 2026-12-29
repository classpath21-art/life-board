import test from 'node:test';
import assert from 'node:assert/strict';
import { finishItem, undoCompleteAndAdded } from '../js/rules/changes.js';
import { latestVisitDate } from '../js/rules/clinics.js';
import { createItem, validateData } from '../js/rules/items.js';
import { itemStatus } from '../js/rules/lists.js';

const payee = { id: 'p', name: '가짜 납부', kindId: null, organization: null, method: null, varies: false, endDate: null, memo: '', sensitive: false };
const doseDefaults = { doseTimes: { morning: '08:00', noon: '12:30', evening: '19:00', bedtime: '22:00' }, doses: [], payees: [payee], payKinds: [], pensions: [], deposits: [] };

const today = '2026-12-26';
const clinic = { id: 'c', name: '가짜 의원', phone: null, address: null, memo: '', sensitive: false };
const visit = (dueDate, repeat = null) => createItem({ type: 'visit', clinicId: 'c', dueDate, repeat }, 'v');
const empty = () => ({ schemaVersion: 15, ...doseDefaults, medicines: [], clinics: [clinic], items: [] });

test('상태는 날짜와 완료 여부로 정한다', () => {
  assert.deepEqual(['2026-12-25', today, '2026-12-27'].map((date) => itemStatus(visit(date), today)), ['check', 'today', 'planned']);
  assert.equal(itemStatus({ ...visit('2026-12-25'), completedAt: today }, today), 'done');
  const medicine = (startDate, days) => itemStatus(createItem({ type: 'medicine', medicineId: 'x', startDate, days }), today);
  assert.equal(medicine('2026-12-27', 1), 'planned');
  assert.equal(medicine('2026-12-26', 5), 'taking');
  assert.equal(medicine('2026-12-20', 7), 'taking'); // 소진일이 오늘
  assert.equal(medicine('2026-12-20', 6), 'check');
});

test('이미 다녀온 방문은 방문일에 완료한 것으로 등록하고 다음 회차를 만든다', () => {
  const before = empty();
  const { data } = finishItem(before, visit('2026-11-14', { kind: 'everyNMonths', months: 2 }), { isNew: true, createId: () => 'n' });
  assert.deepEqual(before, empty());
  assert.equal(validateData(data), null);
  assert.deepEqual(data.items.map((item) => [item.id, item.dueDate, item.completedAt]),
    [['v', '2026-11-14', '2026-11-14'], ['n', '2027-01-14', null]]);
  assert.equal(latestVisitDate(data.items, 'c', today), '2026-11-14');
  assert.deepEqual(undoCompleteAndAdded(data, 'v', null).data.items.map((item) => [item.id, item.completedAt]), [['v', null]]);
});

test('반복 없는 다녀온 방문은 완료 이력에만 남는다', () => {
  const { data } = finishItem(empty(), visit(today), { isNew: true });
  assert.deepEqual(data.items.map((item) => item.completedAt), [today]);
});

test('끝낸 것과 이어서 등록할 일정을 한 번에 기록하고, 할 수 없으면 아무것도 바꾸지 않는다', () => {
  const before = { ...empty(), items: [visit(today)] };
  const added = createItem({ type: 'visit', clinicId: 'c', dueDate: '2027-01-26' }, 'next');
  const done = finishItem(before, before.items[0], { added, today });
  assert.deepEqual(done.data.items.map((item) => [item.id, item.completedAt]), [['v', today], ['next', null]]);
  assert.deepEqual(before.items.map((item) => item.completedAt), [null]);
  assert.deepEqual(undoCompleteAndAdded(done.data, 'v', added, before.items[0]).data, before);
  // 다른 곳에서 이미 끝냈으면 이어서 등록하지 않는다.
  assert.equal(finishItem(done.data, before.items[0], { added }).data, done.data);
  assert.equal(finishItem(empty(), before.items[0], { added }).ok, false);
});
