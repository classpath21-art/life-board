import test from 'node:test';
import assert from 'node:assert/strict';
import { addItem, buildItem, removeItem, restoreItem, undoCompleteAndAdded, updateItem } from '../js/rules/changes.js';
import { completeItem } from '../js/rules/completion.js';
import { weekday } from '../js/rules/dates.js';
import { parseForm } from '../js/rules/form.js';
import { createItem, validateItem } from '../js/rules/items.js';
import { boardCounts, filterItems, groupBoard } from '../js/rules/lists.js';

const payee = { id: 'p', name: '가짜 납부', kindId: null, organization: null, method: null, varies: false, endDate: null, memo: '', sensitive: false };
const doseDefaults = { doseTimes: { morning: '08:00', noon: '12:30', evening: '19:00', bedtime: '22:00' }, doses: [], payees: [payee], payKinds: [], pensions: [], deposits: [] };

const blank = {
  type: 'payment', title: '가짜', payeeId: 'p', dueDate: '2027-01-31', amount: '', time: '', timeIncomplete: false,
  startDate: '', days: '', clinicId: 'c', medicineId: 'x', repeat: 'none', months: '', sensitive: false, memo: '',
};
const errorsOf = (values) => parseForm({ ...blank, ...values }).errors;

function parsed(values) {
  const result = parseForm({ ...blank, ...values });
  assert.equal(result.ok, true, JSON.stringify(result.errors));
  assert.equal(validateItem(buildItem(result.fields)), null);
  return result.fields;
}

test('요일', () => {
  assert.equal(weekday('2027-01-01'), 5);
  assert.equal(weekday('2028-02-29'), 2);
});

test('입력값을 일정 값으로 바꾼다', () => {
  assert.equal(parsed({ amount: ' 50,000원 ' }).amount, 50000);
  assert.equal(parsed({}).amount, null);
  assert.equal(parsed({ type: 'visit', title: ' 가짜 ' }).title, '가짜');
  assert.equal(parsed({ type: 'visit' }).time, null);
  assert.deepEqual(parsed({ repeat: 'everyNMonths', months: '3' }).repeat, { kind: 'everyNMonths', months: 3 });
  assert.equal(buildItem(parsed({ type: 'medicine', startDate: '2027-01-01', days: '10' })).dueDate, '2027-01-10');
});

test('잘못된 칸마다 설명을 돌려준다', () => {
  assert.deepEqual(Object.keys(errorsOf({ type: '' })), ['type']);
  assert.deepEqual(Object.keys(errorsOf({ payeeId: '', dueDate: '', amount: '-1' })), ['payeeId', 'dueDate', 'amount']);
  assert.ok(errorsOf({ amount: '1.5' }).amount);
  assert.ok(errorsOf({ amount: '9'.repeat(20) }).amount);
  assert.ok(errorsOf({ type: 'visit', timeIncomplete: true }).time);
  assert.ok(errorsOf({ repeat: 'everyNMonths', months: '0' }).months);
  assert.deepEqual(Object.keys(errorsOf({ type: 'medicine' })), ['startDate', 'days']);
  assert.ok(errorsOf({ type: 'medicine', medicineId: '' }).medicineId);
  for (const days of ['0', '1.5', '9999999', '9'.repeat(400)]) {
    assert.ok(errorsOf({ type: 'medicine', startDate: '2027-01-01', days }).days, days);
  }
});

test('수정: 기한과 반복이 그대로면 원래 기준일을 지킨다', () => {
  const original = {
    ...createItem({ type: 'payment', payeeId: 'p', dueDate: '2027-02-28', repeat: { kind: 'monthly', anchorDate: '2027-01-31' } }, 'a'),
    completedAt: '2027-02-28', nextId: 'b',
  };
  const data = { schemaVersion: 13, ...doseDefaults, medicines: [], clinics: [], items: [original] };
  const edit = (values) => updateItem(data, 'a', parsed({ dueDate: '2027-02-28', repeat: 'monthly', ...values })).data.items[0];
  assert.deepEqual(edit({ memo: '바꿈' }), { ...original, memo: '바꿈' });
  assert.equal(edit({ dueDate: '2027-02-27' }).repeat.anchorDate, '2027-02-27');
  assert.equal(edit({ repeat: 'yearly' }).repeat.anchorDate, '2027-02-28');
  assert.equal(edit({ repeat: 'none' }).repeat, null);
  assert.equal(updateItem(data, 'x', parsed({})).error.code, 'not-found');
});

test('삭제한 일정을 원래 자리로 되돌린다', () => {
  const items = ['a', 'b', 'c'].map((id) => createItem({ type: 'visit', title: id, clinicId: 'c', dueDate: '2027-01-01' }, id));
  const data = { schemaVersion: 13, ...doseDefaults, medicines: [], clinics: [], items };
  const { data: after, removed, index } = removeItem(data, 'b');
  assert.deepEqual(after.items.map((item) => item.id), ['a', 'c']);
  assert.deepEqual(restoreItem(after, removed, index).data, data);
  assert.equal(restoreItem(data, removed, index).changed, false);
  assert.equal(removeItem(data, 'x').error.code, 'not-found');
});

test('완료 취소는 이어서 등록한 일정도 지우되 바뀌었으면 남긴다', () => {
  const visit = createItem({ type: 'visit', title: '가짜', clinicId: 'c', dueDate: '2027-01-01' }, 'a');
  const added = createItem({ type: 'visit', title: '가짜', clinicId: 'c', dueDate: '2027-02-01' }, 'b');
  const before = { schemaVersion: 13, ...doseDefaults, medicines: [], clinics: [], items: [visit] };
  const after = addItem(completeItem(before, 'a').data, added).data;
  assert.deepEqual(undoCompleteAndAdded(after, 'a', added).data, before);
  assert.equal(undoCompleteAndAdded(after, 'a', null).data.items.length, 2);
  const edited = { ...after, items: [after.items[0], { ...added, memo: '바꿈' }] };
  const kept = undoCompleteAndAdded(edited, 'a', added);
  assert.equal(kept.notice.code, 'added-edited');
  assert.equal(kept.data.items.length, 2);
});

test('목록은 급한 순서로 묶고 종류, 완료, 이름으로 고른다', () => {
  const make = (id, dueDate, extra = {}) => ({ ...createItem({ type: 'visit', title: id, clinicId: 'c', dueDate, time: extra.time }, id), ...extra });
  const items = [
    make('늦음', '2027-01-20'), make('오후', '2027-01-10', { time: '15:00' }), make('시간없음', '2027-01-10', { time: null }),
    make('오전', '2027-01-10', { time: '09:00' }), make('지남', '2027-01-01'),
    make('완료1', '2027-01-02', { completedAt: '2027-01-03' }), make('완료2', '2027-01-01', { completedAt: '2027-01-05' }),
    createItem({ type: 'payment', payeeId: 't', dueDate: '2027-03-01' }, 'Test'),
  ];
  const { groups, laterPayments } = groupBoard(items, '2027-01-10');
  assert.deepEqual(groups.today.map((item) => item.id), ['오전', '오후', '시간없음']);
  assert.deepEqual([groups.overdue.length, groups.visits.length, groups.payments.length, laterPayments], [1, 1, 0, 1]);
  const ids = (options) => filterItems({ items, clinics: [], medicines: [], payees: [{ ...payee, id: 't', name: 'Test', organization: '가짜 기관' }] }, { state: 'active', type: 'all', query: '', ...options }, '2027-01-10').map((item) => item.id);
  assert.deepEqual(ids({ state: 'done' }), ['완료2', '완료1']);
  assert.deepEqual(ids({ state: 'check' }), ['지남']);
  assert.deepEqual(ids({ type: 'visit' }), ['오전', '오후', '시간없음', '늦음']);
  assert.deepEqual(ids({ type: 'payment' }), ['Test']);
  assert.deepEqual(ids({ query: ' test ' }), ['Test']);
  assert.deepEqual(ids({ query: '가짜 기관' }), ['Test']);
  assert.deepEqual(ids({ query: '오전'.normalize('NFD') }), ['오전']);
});

test('현황판은 지남과 오늘을 먼저 모으고 나머지를 종류별로 나눈다', () => {
  const today = '2027-01-10';
  const visit = (id, dueDate) => createItem({ type: 'visit', clinicId: 'c', dueDate }, id);
  const pay = (id, dueDate) => createItem({ type: 'payment', payeeId: id, dueDate }, id);
  const medicine = (id, startDate, days) => createItem({ type: 'medicine', medicineId: id, startDate, days }, id);
  const { groups, laterPayments } = groupBoard([
    visit('먼 방문', '2027-06-01'), visit('방문', '2027-01-17'), visit('지난 방문', '2027-01-09'),
    pay('오늘 납부', today), pay('납부', '2027-02-09'), pay('먼 납부', '2027-02-10'),
    medicine('복용 중', '2027-01-01', 12), medicine('시작 전', '2027-01-11', 10), medicine('긴 약', '2027-01-01', 90), medicine('마지막 날', '2027-01-10', 1),
    { ...visit('완료', today), completedAt: today },
  ], today);
  assert.deepEqual(Object.fromEntries(Object.entries(groups).map(([name, members]) => [name, members.map((item) => item.id)])), {
    overdue: ['지난 방문'], today: ['오늘 납부', '마지막 날'], visits: ['방문', '먼 방문'], medicines: ['복용 중', '시작 전', '긴 약'], payments: ['납부'],
  });
  assert.equal(laterPayments, 1);
});

test('현황판의 숫자는 다니는 병원과 복용 중인 약만 센다', () => {
  const today = '2027-01-10';
  const visit = (id, clinicId, extra = {}) => ({ ...createItem({ type: 'visit', clinicId, dueDate: '2027-02-01' }, id), ...extra });
  const medicine = (id, clinicId, startDate, days, extra = {}) => ({ ...createItem({ type: 'medicine', medicineId: id, clinicId, startDate, days }, id), ...extra });
  assert.deepEqual(boardCounts([
    visit('1', 'a'), visit('2', 'a'), visit('끝난 방문', 'b', { completedAt: today }),
    medicine('복용 중', 'c', today, 5), medicine('소진일 지남', 'a', '2027-01-01', 2), medicine('병원 없음', null, '2027-01-01', 90),
    medicine('시작 전', 'd', '2027-01-11', 5), medicine('끝난 약', 'e', '2027-01-01', 5, { completedAt: today }),
  ], today), { clinics: 2, medicines: 3 });
  assert.deepEqual(boardCounts([], today), { clinics: 0, medicines: 0 });
});
