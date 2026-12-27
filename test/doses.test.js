import test from 'node:test';
import assert from 'node:assert/strict';
import { parseBackup, serializeBackup } from '../js/rules/backup.js';
import { timeLocal } from '../js/rules/dates.js';
import { dueSlots, parseDoseTimes, recordDoses, restoreDoses, todayDoses, weekDoses } from '../js/rules/doses.js';
import { createItem, emptyData, upgradeData, validateData } from '../js/rules/items.js';
import { medicineCatalog } from '../js/rules/medicines.js';

const today = '2026-12-27';
const medicine = (id, slots) => ({
  id, name: `가짜 약 ${id}`, condition: null, directions: null, manufacturer: null, effects: null, dosage: null, memo: '', slots,
});
const item = (medicineId, startDate, days, extra = {}) => ({ ...createItem({ type: 'medicine', medicineId, startDate, days }), ...extra });
const dose = (medicineId, date, slot, status = 'taken', time = null) => ({ medicineId, date, slot, status, time });
const make = (extra = {}) => ({
  ...emptyData(),
  medicines: [medicine('a', ['morning', 'evening']), medicine('b', ['evening']), medicine('c', [])],
  items: [item('a', '2026-12-01', 60), item('b', '2026-12-01', 60), item('c', '2026-12-01', 60)],
  ...extra,
});
const shape = (slots) => slots.map(({ slot, state, entries }) => [slot, state, entries.map((entry) => entry.medicine.id).join('')]);

test('버전 5 데이터에 먹는 때와 복용 기록을 더하고 나머지는 그대로 둔다', () => {
  const { doseTimes, doses, ...rest } = make();
  const version5 = { ...rest, schemaVersion: 5, medicines: rest.medicines.map(({ slots, ...entry }) => entry) };
  const before = structuredClone(version5);
  const data = upgradeData(version5);
  assert.deepEqual(version5, before);
  assert.equal(validateData(data), null);
  assert.deepEqual(data, { ...rest, doseTimes, doses, medicines: rest.medicines.map((entry) => ({ ...entry, slots: [] })) });
  assert.deepEqual(parseBackup(JSON.stringify(version5)).data, data);
});

test('잘못된 복용 시간과 기록은 거부하고 바른 기록은 백업에 담는다', () => {
  const good = dose('a', today, 'morning', 'taken', '08:10');
  const data = make({ doses: [good, dose('a', today, 'evening', 'skipped')] });
  assert.deepEqual(parseBackup(serializeBackup(data)).data, data);
  for (const patch of [{ medicineId: 'x' }, { date: '2026-02-30' }, { slot: 'night' }, { status: 'missing' }, { time: '24:00' }, { extra: 1 }]) {
    assert.ok(validateData(make({ doses: [{ ...good, ...patch }] })), JSON.stringify(patch));
  }
  for (const doses of [null, [null], [good, { ...good, status: 'skipped' }]]) assert.ok(validateData(make({ doses })));
  for (const patch of [{ noon: '07:00' }, { noon: '8시' }, { extra: '09:00' }]) {
    assert.ok(validateData(make({ doseTimes: { ...make().doseTimes, ...patch } })));
  }
});

test('복용 시간은 하루의 순서대로 입력한다', () => {
  const times = make().doseTimes;
  assert.deepEqual(parseDoseTimes(times), { ok: true, fields: times });
  assert.deepEqual(Object.keys(parseDoseTimes({ ...times, noon: '', bedtime: '19:00' }).errors), ['noon', 'bedtime']);
  assert.deepEqual(dueSlots(times, '12:30'), ['morning', 'noon']);
  assert.equal(timeLocal(new Date(2026, 11, 27, 8, 5)), '08:05');
});

test('오늘 먹을 약을 때마다 묶고 상태를 정한다', () => {
  assert.deepEqual(shape(todayDoses(make(), today, '07:59')), [['morning', 'later', 'a'], ['evening', 'later', 'ab']]);
  assert.deepEqual(shape(todayDoses(make(), today, '08:00')), [['morning', 'missing', 'a'], ['evening', 'later', 'ab']]);
  const recorded = make({ doses: [dose('a', today, 'morning'), dose('a', today, 'evening'), dose('b', today, 'evening', 'skipped')] });
  assert.deepEqual(shape(todayDoses(recorded, today, '08:00')), [['morning', 'taken', 'a'], ['evening', 'skipped', 'ab']]);
});

test('기간 밖이거나 복용 완료한 약은 빼고, 겹쳐 등록한 약은 한 번만 보여준다', () => {
  const only = (items) => shape(todayDoses(make({ items }), today, '20:00')).map(([, , ids]) => ids).join('/');
  assert.equal(only([item('b', '2026-12-28', 5)]), '');
  assert.equal(only([item('b', '2026-12-20', 7)]), '');
  assert.equal(only([item('b', '2026-12-20', 8)]), 'b');
  assert.equal(only([item('b', today, 5, { completedAt: today })]), '');
  assert.equal(only([item('b', '2026-12-20', 8), item('b', today, 60)]), 'b');
  assert.equal(only([item('b', '2026-12-20', 8, { completedAt: today }), item('b', today, 60)]), 'b');
});

test('일정이나 병원의 이름 숨기기를 따른다', () => {
  const [{ entries }] = todayDoses(make({ items: [item('b', today, 5, { sensitive: true })] }), today, '20:00');
  assert.equal(entries[0].hidden, true);
});

test('기록하고, 지우고, 되돌린다', () => {
  const before = make({ doses: [dose('b', today, 'evening', 'skipped', '19:05'), dose('b', '2026-12-26', 'evening')] });
  const copy = structuredClone(before);
  const target = { date: today, slot: 'evening', medicineIds: ['a', 'b'] };
  const result = recordDoses(before, target, 'taken', '19:10');
  assert.deepEqual(before, copy);
  assert.equal(validateData(result.data), null);
  assert.deepEqual(result.data.doses, [before.doses[1], dose('a', today, 'evening', 'taken', '19:10'), dose('b', today, 'evening', 'taken', '19:10')]);
  assert.deepEqual(new Set(restoreDoses(result.data, target, result.previous).data.doses), new Set(before.doses));
  assert.deepEqual(recordDoses(result.data, target, null).data.doses, [before.doses[1]]);
  assert.equal(recordDoses(before, { ...target, medicineIds: ['x'] }, 'taken').error.code, 'not-found');
});

test('최근 7일은 첫 기록보다 앞선 날을 기록 없음으로 세지 않는다', () => {
  const states = (data, time = '12:00') => Object.fromEntries(weekDoses(data, today, time).rows.map(({ slot, cells }) => [slot, cells.map(({ state }) => state)]));
  const none = null;
  assert.deepEqual(states(make()), {
    morning: [none, none, none, none, none, none, 'missing'], evening: [none, none, none, none, none, none, 'later'],
  });
  const data = make({ doses: [
    dose('a', '2026-12-23', 'morning'), dose('a', '2026-12-25', 'morning', 'skipped'), dose('a', today, 'morning'),
    dose('b', '2026-12-26', 'evening'),
  ] });
  assert.deepEqual(states(data), {
    morning: [none, none, 'taken', 'missing', 'skipped', 'missing', 'taken'], evening: [none, none, none, none, none, 'taken', 'later'],
  });
  assert.deepEqual(weekDoses(data, today, '12:00').counts, { taken: 3, skipped: 1, missing: 2 });
  assert.deepEqual(weekDoses(data, today, '12:00').dates.length, 7);
  // 먹는 때를 바꾸거나 일정을 지워도 지난 기록은 남는다.
  assert.deepEqual(states({ ...data, items: [] }).morning, [none, none, 'taken', none, 'skipped', none, 'taken']);
});

test('약을 지우면 기록도 지우고 함께 되돌린다', () => {
  const data = make({ items: [], doses: [dose('a', today, 'morning'), dose('b', today, 'evening')] });
  const removed = medicineCatalog.remove(data, 'a');
  assert.deepEqual(removed.data.doses, [data.doses[1]]);
  assert.equal(validateData(removed.data), null);
  const restored = medicineCatalog.restore(removed.data, removed).data;
  assert.deepEqual(restored.medicines, data.medicines);
  assert.deepEqual(new Set(restored.doses), new Set(data.doses));
});
