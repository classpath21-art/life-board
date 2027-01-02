import test from 'node:test';
import assert from 'node:assert/strict';
import { completeItem, undoComplete } from '../js/rules/completion.js';
import { createItem, validateData } from '../js/rules/items.js';

const payee = { id: 'p', name: '가짜 납부', kindId: null, organization: null, method: null, varies: false, endDate: null, aliases: [], memo: '', sensitive: false };
const doseDefaults = { doseTimes: { morning: '08:00', noon: '12:30', evening: '19:00', bedtime: '22:00' }, doses: [], questions: [], measures: [], measureRanges: { high: null, low: null, before: null, after: null }, claims: [], labTests: [], labs: [], meterReadings: [], lifeKinds: [], notes: [], allergies: [], payees: [payee], payKinds: [], pensions: [], deposits: [] };

const medicineEntry = { id: 'x', name: '가짜 약', condition: null, directions: null, manufacturer: null, effects: null, dosage: null, memo: '', slots: [], schedule: { kind: 'daily' }, look: null, photo: null, ray: null, must: false, prescribed: true };

const today = '2027-06-15';

function dataWith(...items) {
  return { schemaVersion: 28, ...doseDefaults, medicines: [medicineEntry], clinics: [{ id: 'c', name: '가짜 의원', phone: '02-000-0000', address: '가짜 주소', aliases: [], memo: '', sensitive: false }], items };
}

function monthly(dueDate = '2027-01-31') {
  return createItem({
    type: 'payment', payeeId: 'p', dueDate, amount: 1000, memo: '예시', sensitive: true, repeat: { kind: 'monthly' },
  }, 'a');
}

function complete(data, id, nextId = 'b') {
  const result = completeItem(data, id, { today, createId: () => nextId });
  assert.equal(result.ok, true);
  assert.equal(validateData(result.data), null);
  return result;
}

function edit(data, id, patch) {
  return { ...data, items: data.items.map((item) => (item.id === id ? { ...item, ...patch } : item)) };
}

const find = (data, id) => data.items.find((item) => item.id === id);

test('다음 회차는 완료일이 아니라 원래 기한에서 만들고 지났어도 건너뛰지 않는다', () => {
  const before = dataWith(monthly());
  const snapshot = structuredClone(before);
  const { data } = complete(before, 'a');
  assert.deepEqual(before, snapshot);
  assert.equal(find(data, 'a').completedAt, today);
  assert.equal(find(data, 'a').nextId, 'b');
  assert.deepEqual(find(data, 'b'), { ...monthly(), id: 'b', dueDate: '2027-02-28', memo: '' });
  assert.equal(find(complete(data, 'b', 'c').data, 'c').dueDate, '2027-03-31');
});

test('두 번 완료해도 다음 회차는 하나다', () => {
  const first = complete(dataWith(monthly()), 'a');
  const second = complete(first.data, 'a', 'c');
  assert.equal(second.changed, false);
  assert.deepEqual(second.data, first.data);
  assert.equal(second.data.items.length, 2);
});

test('반복이 없는 일정과 약은 다음 회차를 만들지 않는다', () => {
  const visit = createItem({ type: 'visit', title: '가짜 방문', clinicId: 'c', dueDate: today, time: '09:30' }, 'v');
  const medicine = createItem({ type: 'medicine', medicineId: 'x', startDate: today, days: 3 }, 'm');
  let { data } = complete(dataWith(visit, medicine), 'v');
  ({ data } = complete(data, 'm'));
  assert.equal(data.items.length, 2);
  assert.ok(data.items.every((item) => item.completedAt === today && item.nextId === null));
});

test('완료를 취소하면 다음 회차도 지워져 처음 상태가 된다', () => {
  const before = dataWith(monthly());
  const result = undoComplete(complete(before, 'a').data, 'a');
  assert.equal(result.notice, null);
  assert.deepEqual(result.data, before);
  assert.equal(undoComplete(result.data, 'a').changed, false);
});

test('다음 회차가 완료되었으면 남기고 알리며 다시 완료해도 중복되지 않는다', () => {
  const both = complete(complete(dataWith(monthly()), 'a').data, 'b', 'c').data;
  const undone = undoComplete(both, 'a');
  assert.equal(undone.notice.code, 'next-completed');
  assert.equal(find(undone.data, 'a').completedAt, null);
  assert.deepEqual(find(undone.data, 'b'), find(both, 'b'));
  assert.deepEqual(complete(undone.data, 'a', 'd').data, both);
});

test('다음 회차가 수정되었으면 남기고 알린다', () => {
  const { data } = complete(dataWith(monthly()), 'a');
  const patches = [{ memo: '바꿈' }, { amount: 2000 }, { repeat: null },
    { dueDate: '2027-03-02', repeat: { kind: 'monthly', anchorDate: '2027-03-02' } }];
  for (const patch of patches) {
    const edited = edit(data, 'b', patch);
    const undone = undoComplete(edited, 'a');
    assert.equal(undone.notice.code, 'next-edited');
    assert.deepEqual(find(undone.data, 'b'), find(edited, 'b'));
    assert.equal(complete(undone.data, 'a', 'd').data.items.length, 2);
  }
});

test('다음 회차를 이미 지웠어도 취소하고 다시 완료할 수 있다', () => {
  const { data } = complete(dataWith(monthly()), 'a');
  const removed = { ...data, items: data.items.filter((item) => item.id !== 'b') };
  const undone = undoComplete(removed, 'a');
  assert.equal(undone.notice, null);
  assert.equal(complete(undone.data, 'a', 'c').data.items.length, 2);
});

test('없는 일정과 만들 수 없는 날짜는 오류로 돌려준다', () => {
  assert.equal(completeItem(dataWith(), 'x').error.code, 'not-found');
  assert.equal(undoComplete(dataWith(), 'x').error.code, 'not-found');
  assert.equal(completeItem(dataWith(monthly('9999-12-31')), 'a').error.code, 'date-range');
});
