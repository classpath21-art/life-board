import test from 'node:test';
import assert from 'node:assert/strict';
import { addItem, buildItem, removeItem, restoreItem, undoCompleteAndAdded, updateItem } from '../js/rules/changes.js';
import { completeItem } from '../js/rules/completion.js';
import { weekday } from '../js/rules/dates.js';
import { parseForm } from '../js/rules/form.js';
import { createItem, validateItem } from '../js/rules/items.js';
import { filterItems, groupPending } from '../js/rules/lists.js';

const blank = {
  type: 'payment', title: '가짜', dueDate: '2027-01-31', amount: '', time: '', timeIncomplete: false,
  startDate: '', days: '', clinicId: 'c', repeat: 'none', months: '', sensitive: false, memo: '',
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
  assert.equal(parsed({ title: ' 가짜 ' }).title, '가짜');
  assert.equal(parsed({ type: 'visit' }).time, null);
  assert.deepEqual(parsed({ repeat: 'everyNMonths', months: '3' }).repeat, { kind: 'everyNMonths', months: 3 });
  assert.equal(buildItem(parsed({ type: 'medicine', startDate: '2027-01-01', days: '10' })).dueDate, '2027-01-10');
});

test('잘못된 칸마다 설명을 돌려준다', () => {
  assert.deepEqual(Object.keys(errorsOf({ type: '' })), ['type']);
  assert.deepEqual(Object.keys(errorsOf({ title: ' ', dueDate: '', amount: '-1' })), ['title', 'dueDate', 'amount']);
  assert.ok(errorsOf({ amount: '1.5' }).amount);
  assert.ok(errorsOf({ amount: '9'.repeat(20) }).amount);
  assert.ok(errorsOf({ type: 'visit', timeIncomplete: true }).time);
  assert.ok(errorsOf({ repeat: 'everyNMonths', months: '0' }).months);
  assert.deepEqual(Object.keys(errorsOf({ type: 'medicine' })), ['startDate', 'days']);
  for (const days of ['0', '1.5', '9999999', '9'.repeat(400)]) {
    assert.ok(errorsOf({ type: 'medicine', startDate: '2027-01-01', days }).days, days);
  }
});

test('수정: 기한과 반복이 그대로면 원래 기준일을 지킨다', () => {
  const original = {
    ...createItem({ type: 'payment', title: '가짜', dueDate: '2027-02-28', repeat: { kind: 'monthly', anchorDate: '2027-01-31' } }, 'a'),
    completedAt: '2027-02-28', nextId: 'b',
  };
  const data = { schemaVersion: 3, clinics: [], items: [original] };
  const edit = (values) => updateItem(data, 'a', parsed({ dueDate: '2027-02-28', repeat: 'monthly', ...values })).data.items[0];
  assert.deepEqual(edit({ title: '바꿈' }), { ...original, title: '바꿈' });
  assert.equal(edit({ dueDate: '2027-02-27' }).repeat.anchorDate, '2027-02-27');
  assert.equal(edit({ repeat: 'yearly' }).repeat.anchorDate, '2027-02-28');
  assert.equal(edit({ repeat: 'none' }).repeat, null);
  assert.equal(updateItem(data, 'x', parsed({})).error.code, 'not-found');
});

test('삭제한 일정을 원래 자리로 되돌린다', () => {
  const items = ['a', 'b', 'c'].map((id) => createItem({ type: 'visit', title: id, clinicId: 'c', dueDate: '2027-01-01' }, id));
  const data = { schemaVersion: 3, clinics: [], items };
  const { data: after, removed, index } = removeItem(data, 'b');
  assert.deepEqual(after.items.map((item) => item.id), ['a', 'c']);
  assert.deepEqual(restoreItem(after, removed, index).data, data);
  assert.equal(restoreItem(data, removed, index).changed, false);
  assert.equal(removeItem(data, 'x').error.code, 'not-found');
});

test('완료 취소는 이어서 등록한 일정도 지우되 바뀌었으면 남긴다', () => {
  const visit = createItem({ type: 'visit', title: '가짜', clinicId: 'c', dueDate: '2027-01-01' }, 'a');
  const added = createItem({ type: 'visit', title: '가짜', clinicId: 'c', dueDate: '2027-02-01' }, 'b');
  const before = { schemaVersion: 3, clinics: [], items: [visit] };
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
    createItem({ type: 'payment', title: 'Test', dueDate: '2027-03-01' }, 'Test'),
  ];
  const groups = groupPending(items, '2027-01-10');
  assert.deepEqual(groups.today.map((item) => item.id), ['오전', '오후', '시간없음']);
  assert.deepEqual([groups.overdue.length, groups.within7.length, groups.within30.length, groups.later.length], [1, 0, 1, 1]);
  const ids = (options) => filterItems(items, [], { completed: false, type: 'all', query: '', ...options }).map((item) => item.id);
  assert.deepEqual(ids({ completed: true }), ['완료2', '완료1']);
  assert.deepEqual(ids({ type: 'payment' }), ['Test']);
  assert.deepEqual(ids({ query: ' test ' }), ['Test']);
  assert.deepEqual(ids({ query: '오전'.normalize('NFD') }), ['오전']);
});
