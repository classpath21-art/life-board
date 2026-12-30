import test from 'node:test';
import assert from 'node:assert/strict';
import { parseBackup, serializeBackup } from '../js/rules/backup.js';
import { timeLocal } from '../js/rules/dates.js';
import { dueSlots, parseDoseTimes, recordDoses, restingMedicines, restoreDoses, todayDoses, unplannedMedicines, upcomingDoseDays, weekDoses } from '../js/rules/doses.js';
import { createItem, emptyData, upgradeData, validateData } from '../js/rules/items.js';
import { medicineCatalog, parseMedicineForm } from '../js/rules/medicines.js';

const today = '2026-12-27';
const medicine = (id, slots, schedule = { kind: 'daily' }) => ({
  id, name: `가짜 약 ${id}`, condition: null, directions: null, manufacturer: null, effects: null, dosage: null, memo: '', slots, schedule, look: null, photo: null, ray: null, must: false, prescribed: true,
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
  const version5 = { ...rest, schemaVersion: 5, medicines: rest.medicines.map(({ slots, schedule, look, photo, ray, must, prescribed, ...entry }) => entry) };
  const before = structuredClone(version5);
  const data = upgradeData(version5);
  assert.deepEqual(version5, before);
  assert.equal(validateData(data), null);
  assert.deepEqual(data, { ...rest, doseTimes, doses, medicines: rest.medicines.map((entry) => ({ ...entry, slots: [], schedule: { kind: 'daily' }, look: null, photo: null, ray: null, must: false, prescribed: true })) });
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

// 2026-12-27은 일요일이다.
const everyTwo = (anchorDate = null) => ({ kind: 'everyNDays', days: 2, anchorDate });
const only = (schedule, doses = [], items = [item('b', '2026-12-01', 60)]) => ({
  ...emptyData(), medicines: [medicine('b', ['bedtime'], schedule)], items, doses,
});
const isToday = (data, date = today) => todayDoses(data, date, '23:00').length === 1;
const nextOf = (data, date = today) => restingMedicines(data, date).map(({ next }) => next);

test('버전 6 데이터의 약은 매일 먹는 약이 되고 기록은 남는다', () => {
  const data = make({ doses: [dose('a', today, 'morning')] });
  const version6 = { ...data, schemaVersion: 6, medicines: data.medicines.map(({ schedule, look, photo, ray, must, prescribed, ...entry }) => entry) };
  assert.deepEqual(upgradeData(version6), data);
  assert.deepEqual(parseBackup(JSON.stringify(version6)).data, data);
  for (const schedule of [everyTwo(), everyTwo(today), { kind: 'weekdays', weekdays: [1, 3, 5] }]) assert.equal(validateData(only(schedule)), null);
});

test('며칠마다 먹는 약은 마지막으로 먹은 날부터 센다', () => {
  const yesterday = only(everyTwo('2026-12-26'));
  assert.equal(isToday(yesterday), false);
  assert.deepEqual(nextOf(yesterday), ['2026-12-28']);
  assert.equal(isToday(yesterday, '2026-12-28'), true);
  // 기록하지 않으면 계속 나온다.
  assert.equal(isToday(yesterday, '2026-12-30'), true);
  // 하루 늦게 먹거나 건너뛰면 그날부터 다시 센다.
  for (const status of ['taken', 'skipped']) {
    const late = only(everyTwo('2026-12-26'), [dose('b', '2026-12-29', 'bedtime', status)]);
    assert.equal(isToday(late, '2026-12-29'), true);
    assert.deepEqual(nextOf(late, '2026-12-30'), ['2026-12-31']);
  }
  // 오늘 이미 먹었다고 적었으면 다음 차례는 이틀 뒤다.
  assert.deepEqual(nextOf(only(everyTwo(today))), ['2026-12-29']);
});

test('먹은 날을 모르면 시작일부터 나오고 새 처방에도 이어서 센다', () => {
  const fresh = only(everyTwo(), [], [item('b', today, 10)]);
  assert.equal(isToday(fresh), true);
  assert.equal(isToday(fresh, '2026-12-26'), false);
  const renewed = only(everyTwo(), [dose('b', '2026-12-26', 'bedtime')], [item('b', '2026-12-01', 26), item('b', today, 30)]);
  assert.deepEqual(nextOf(renewed), ['2026-12-28']);
  // 남은 복용 기간에 차례가 없다.
  assert.deepEqual(nextOf(only(everyTwo('2026-12-26'), [], [item('b', '2026-12-01', 27)])), [null]);
});

test('요일마다 먹는 약은 고른 요일에만 나온다', () => {
  const data = only({ kind: 'weekdays', weekdays: [1, 3, 5] });
  assert.equal(isToday(data), false);
  assert.deepEqual(nextOf(data), ['2026-12-28']);
  assert.equal(isToday(data, '2026-12-28'), true);
  assert.equal(isToday(data, '2026-12-29'), false);
  assert.deepEqual(nextOf(data, '2026-12-29'), ['2026-12-30']);
});

test('먹는 날이 아닌 날은 기록 없음으로 세지 않고, 먹었으면 기록할 수 있다', () => {
  const week = (data, date) => {
    const { rows, counts } = weekDoses(data, date, '23:00');
    return [rows[0].cells.map(({ state }) => state), counts];
  };
  const data = only(everyTwo(), [dose('b', '2026-12-21', 'bedtime'), dose('b', '2026-12-23', 'bedtime')]);
  // 25일이 차례였고 기록이 없어 오늘도 차례다. 26일은 겹쳐 세지 않는다.
  assert.deepEqual(week(data, today), [['taken', 'off', 'taken', 'off', 'missing', 'off', 'missing'], { taken: 2, skipped: 0, missing: 2 }]);
  const early = recordDoses(data, { date: '2026-12-24', slot: 'bedtime', medicineIds: ['b'] }, 'taken').data;
  assert.deepEqual(week(early, today)[0], ['taken', 'off', 'taken', 'taken', 'off', 'missing', 'missing']);
  const weekdays = only({ kind: 'weekdays', weekdays: [1, 3, 5] }, [dose('b', '2026-12-21', 'bedtime')]);
  assert.deepEqual(week(weekdays, today)[0], ['taken', 'off', 'missing', 'off', 'missing', 'off', 'off']);
  // 매일 먹는 약과 같은 때면 먹는 날인 약만으로 상태를 정한다.
  const mixed = { ...weekdays, medicines: [...weekdays.medicines, medicine('a', ['bedtime'])], items: [...weekdays.items, item('a', '2026-12-01', 60)],
    doses: [dose('a', today, 'bedtime')] };
  assert.deepEqual(shape(todayDoses(mixed, today, '23:00')), [['bedtime', 'taken', 'a']]);
  assert.equal(weekDoses(mixed, today, '23:00').rows[0].cells.at(-1).state, 'taken');
});

test('먹는 간격 입력을 검사한다', () => {
  const parse = (schedule, slots = ['bedtime']) => parseMedicineForm({
    name: '가짜 약', condition: '', directions: '', manufacturer: '', effects: '', dosage: '', memo: '', slots,
    schedule: { kind: 'daily', days: '2', anchorDate: '', weekdays: [], ...schedule },
  }, today);
  assert.deepEqual(parse({}).fields.schedule, { kind: 'daily' });
  assert.deepEqual(parse({ kind: 'everyNDays', anchorDate: today }).fields.schedule, everyTwo(today));
  assert.deepEqual(parse({ kind: 'everyNDays' }).fields.schedule, everyTwo());
  assert.deepEqual(parse({ kind: 'weekdays', weekdays: [1, 5, 0] }).fields.schedule, { kind: 'weekdays', weekdays: [0, 1, 5] });
  for (const days of ['', '1', '91', '2.5', '이틀']) assert.equal(parse({ kind: 'everyNDays', days }).errors.schedule.part, 'days');
  assert.equal(parse({ kind: 'everyNDays', anchorDate: '2026-12-28' }).errors.schedule.part, 'anchorDate');
  assert.equal(parse({ kind: 'weekdays' }).errors.schedule.part, 'weekdays');
  assert.deepEqual(Object.keys(parse({ kind: 'everyNDays' }, []).errors), ['slots']);
  assert.equal(parse({}, []).ok, true);
});

test('저장하기 전에 다음 먹는 날을 미리 센다', () => {
  const days = (schedule, doses, items, id = 'b') => upcomingDoseDays(only(schedule, doses, items), id, schedule, today).map((date) => date.slice(5));
  const weekdays = { kind: 'weekdays', weekdays: [0, 2, 4] };
  // 일요일에 먹으면 화, 목, 토. 요일로 고르면 목요일 다음이 일요일이다.
  assert.deepEqual(days(everyTwo(today)), ['12-29', '12-31', '01-02']);
  assert.deepEqual(days(weekdays), ['12-27', '12-29', '12-31']);
  assert.deepEqual(days(weekdays, [dose('b', today, 'bedtime')]), ['12-29', '12-31', '01-03']);
  // 기록이 있으면 적은 날보다 늦은 기록부터 세고, 차례가 지났으면 오늘부터다.
  assert.deepEqual(days(everyTwo('2026-12-20'), [dose('b', '2026-12-26', 'bedtime')]), ['12-28', '12-30', '01-01']);
  assert.deepEqual(days(everyTwo('2026-12-20')), ['12-27', '12-29', '12-31']);
  // 아직 시작하지 않은 약은 시작일부터. 시작일을 모르는 새 약은 세지 않는다.
  const later = [item('b', '2027-01-04', 30)];
  assert.deepEqual(days(everyTwo(), [], later), ['01-04', '01-06', '01-08']);
  assert.deepEqual(days(weekdays, [], later), ['01-05', '01-07', '01-10']);
  assert.deepEqual(days(everyTwo(), [], [], null), []);
  assert.deepEqual(days(everyTwo(today), [], [], null), ['12-29', '12-31', '01-02']);
});

test('꼭 챙길 약은 같은 때의 맨 앞에 두고, 오늘 복용에 나올 수 없으면 까닭을 알린다', () => {
  const must = (id, slots, schedule) => ({ ...medicine(id, slots, schedule), must: true, prescribed: true });
  const data = make({ medicines: [medicine('a', ['evening']), must('b', ['evening'])] , items: [item('a', '2026-12-01', 60), item('b', '2026-12-01', 60)] });
  assert.deepEqual(shape(todayDoses(data, today, '20:00')), [['evening', 'missing', 'ba']]);

  const told = (entry, items) => unplannedMedicines(make({ medicines: [entry], items }), today).map(({ reason, endDate, hidden }) => [reason, endDate, hidden]);
  assert.deepEqual(told(must('b', ['evening']), []), [['none', null, false]]);
  assert.deepEqual(told(medicine('b', ['evening']), []), [], '표시하지 않은 약은 알리지 않는다');
  // 소진일 당일까지는 먹고, 다음 날부터 알린다.
  assert.deepEqual(told(must('b', ['evening']), [item('b', '2026-12-20', 8)]), []);
  assert.deepEqual(told(must('b', ['evening']), [item('b', '2026-12-20', 7)]), [['ended', '2026-12-26', false]]);
  assert.deepEqual(told(must('b', ['evening']), [item('b', '2026-12-01', 60, { completedAt: '2026-12-25', sensitive: true })]), [['ended', '2026-12-25', true]]);
  // 앞으로 시작할 일정이 있거나 쉬는 날이면 알리지 않는다.
  assert.deepEqual(told(must('b', ['evening']), [item('b', '2027-01-05', 30)]), []);
  assert.deepEqual(told(must('b', ['evening'], { kind: 'weekdays', weekdays: [1] }), [item('b', '2026-12-01', 60)]), []);
  assert.deepEqual(told(must('b', []), [item('b', '2026-12-01', 60)]), [['slots', null, false]]);
  const last = unplannedMedicines(make({ medicines: [must('b', ['evening'])], items: [item('b', '2026-12-10', 5), item('b', '2026-11-01', 5)] }), today)[0].last;
  assert.equal(last.startDate, '2026-12-10', '늦게 끝난 일정을 이어받는다');
});
