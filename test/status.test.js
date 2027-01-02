import test from 'node:test';
import assert from 'node:assert/strict';
import { finishItem, undoCompleteAndAdded } from '../js/rules/changes.js';
import { completeItem, redoComplete, undoComplete } from '../js/rules/completion.js';
import { latestVisitDate } from '../js/rules/clinics.js';
import { createItem, validateData } from '../js/rules/items.js';
import { itemStatus } from '../js/rules/lists.js';

const payee = { id: 'p', name: '가짜 납부', kindId: null, organization: null, method: null, varies: false, endDate: null, aliases: [], memo: '', sensitive: false };
const doseDefaults = { doseTimes: { morning: '08:00', noon: '12:30', evening: '19:00', bedtime: '22:00' }, doses: [], questions: [], measures: [], measureRanges: { high: null, low: null, before: null, after: null }, claims: [], labTests: [], labs: [], meterReadings: [], lifeKinds: [], notes: [], allergies: [], payees: [payee], payKinds: [], pensions: [], deposits: [] };

const today = '2026-12-26';
const clinic = { id: 'c', name: '가짜 의원', phone: null, address: null, aliases: [], memo: '', sensitive: false };
const visit = (dueDate, repeat = null) => createItem({ type: 'visit', clinicId: 'c', dueDate, repeat }, 'v');
const empty = () => ({ schemaVersion: 29, ...doseDefaults, medicines: [], clinics: [clinic], items: [] });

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

test('완료 이력에서 취소하고 다시 끝내도 이어서 등록한 일정이 두 개가 되지 않는다', () => {
  const before = { ...empty(), items: [visit(today)] };
  const next = (id, fields = {}) => createItem({ type: 'visit', clinicId: 'c', dueDate: '2027-01-26', ...fields }, id);
  const redo = (first, second) => {
    const undone = undoComplete(finishItem(before, before.items[0], { added: first, today }).data, 'v').data;
    const snapshot = JSON.stringify(undone);
    const again = finishItem(undone, undone.items[0], { added: second, today });
    assert.equal(JSON.stringify(undone), snapshot);
    return again;
  };
  const same = redo(next('n1'), next('n2', { time: '10:30' }));
  assert.deepEqual(same.data.items.map(({ id, time }) => [id, time]), [['v', null], ['n1', '10:30']]);
  assert.equal(same.existing.id, 'n1');
  // 시간이나 날짜, 병원이 다르면 다른 방문이다.
  for (const fields of [{ time: '15:00' }, { dueDate: '2027-01-27' }, { clinicId: 'd' }]) {
    const other = redo(next('n1', { time: '10:30' }), next('n2', { time: '10:30', ...fields }));
    assert.deepEqual(other.data.items.map(({ id }) => id), ['v', 'n1', 'n2']);
  }
  const medicine = (id, startDate) => createItem({ type: 'medicine', medicineId: 'm', startDate, days: 10 }, id);
  const old = medicine('old', '2026-12-17');
  const taken = finishItem({ ...empty(), items: [old] }, old, { added: medicine('n1', '2026-12-27'), today }).data;
  const cancelled = undoComplete(taken, 'old').data;
  assert.deepEqual(finishItem(cancelled, cancelled.items[0], { added: medicine('n2', '2026-12-27'), today }).data.items.map(({ id }) => id), ['old', 'n1']);
});

test('다녀온 방문의 등록을 되돌리면 방문도 지우고, 그 사이에 고쳤으면 남긴다', () => {
  const before = empty();
  const item = visit('2026-11-14', { kind: 'monthly' });
  const added = createItem({ type: 'visit', clinicId: 'c', dueDate: '2027-01-26' }, 'next');
  const { data } = finishItem(before, item, { isNew: true, added, changes: { treatmentCost: 5000, medicineCost: null }, createId: () => 'n' });
  assert.equal(data.items.length, 3);
  assert.deepEqual(undoCompleteAndAdded(data, 'v', added, item, true).data, before);
  const edited = { ...data, items: data.items.map((entry) => (entry.id === 'v' ? { ...entry, memo: '고침' } : entry)) };
  const kept = undoCompleteAndAdded(edited, 'v', added, item, true);
  assert.ok(kept.notice);
  assert.ok(kept.data.items.some(({ id }) => id === 'v'));
});

test('완료 취소를 되돌리면 완료와 다음 회차가 원래 자리로 돌아온다', () => {
  const start = { ...empty(), items: [visit(today, { kind: 'monthly' }), createItem({ type: 'visit', clinicId: 'c', dueDate: '2027-03-01' }, 'other')] };
  const done = completeItem(start, 'v', { today, createId: () => 'n' }).data;
  const undo = undoComplete(done, 'v');
  assert.deepEqual(undo.data.items.map(({ id }) => id), ['v', 'other']);
  assert.deepEqual(redoComplete(undo.data, undo.undone).data, done);
  const edited = { ...undo.data, items: undo.data.items.map((entry) => (entry.id === 'v' ? { ...entry, memo: '고침' } : entry)) };
  assert.equal(redoComplete(edited, undo.undone).ok, false);
  assert.equal(redoComplete(empty(), undo.undone).ok, false);
});
