// 진료 때 물어볼 것과 들은 말.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseBackup, serializeBackup } from '../js/rules/backup.js';
import { finishItem, undoCompleteAndAdded, updateItem } from '../js/rules/changes.js';
import { clinicCatalog } from '../js/rules/clinics.js';
import { createItem, emptyData, upgradeData, validateData } from '../js/rules/items.js';
import { addQuestion, clinicQuestions, nextVisit, pastAdvice, removeQuestion, restoreQuestion, setAsked } from '../js/rules/questions.js';

const clinic = (id) => ({ id, name: `가짜 의원 ${id}`, phone: null, address: null, aliases: [], memo: '', sensitive: false });
const visit = (id, clinicId, dueDate, extra = {}) => ({ ...createItem({ type: 'visit', clinicId, dueDate }, id), ...extra });
const question = (id, clinicId, asked = false) => ({ id, clinicId, text: `가짜 질문 ${id}`, asked });
const base = (extra = {}) => ({ ...emptyData(), clinics: [clinic('a'), clinic('b')], ...extra });

test('버전 17 데이터에 빈 들은 말과 물어볼 것을 더한다', () => {
  const version17 = () => {
    const { questions, ...rest } = base();
    const { advice, ...old } = visit('v', 'a', '2026-12-27');
    return { ...rest, schemaVersion: 17, items: [old] };
  };
  const before = version17();
  const data = upgradeData(before);
  assert.deepEqual(before, version17());
  assert.equal(validateData(data), null);
  assert.deepEqual(data, { ...before, schemaVersion: 28, questions: [], items: [visit('v', 'a', '2026-12-27')] });
});

test('물어볼 것을 넣고, 표시하고, 지우고, 되돌리며 백업에도 남긴다', () => {
  assert.equal(addQuestion(base(), 'a', '  ').error.code, 'empty');
  const added = addQuestion(base(), 'a', ' 가짜 질문 x ', 'x').data;
  assert.deepEqual(added.questions, [question('x', 'a')]);
  assert.deepEqual(parseBackup(serializeBackup(added)).data, added);
  const asked = setAsked(added, 'x', true).data;
  assert.deepEqual(asked.questions, [question('x', 'a', true)]);
  assert.equal(setAsked(added, 'y', true).error.code, 'not-found');
  const removed = removeQuestion(asked, 'x');
  assert.deepEqual(removed.data.questions, []);
  assert.deepEqual(restoreQuestion(removed.data, removed).data, asked);
  assert.equal(restoreQuestion(asked, removed).data, asked);
  assert.equal(restoreQuestion({ ...removed.data, clinics: [] }, removed).changed, false);
  for (const wrong of [question('x', 'z'), { ...question('x', 'a'), text: ' ' }, { ...question('x', 'a'), asked: 1 }, { ...question('x', 'a'), extra: 1 }]) {
    assert.notEqual(validateData({ ...added, questions: [wrong] }), null);
  }
});

test('방문을 기록하면 그 병원의 물어본 것만 빠지고, 되돌리면 제자리로 온다', () => {
  const item = visit('v', 'a', '2026-12-27', { repeat: { kind: 'monthly', anchorDate: '2026-12-27' } });
  const questions = [question('1', 'a', true), question('2', 'b', true), question('3', 'a'), question('4', 'a', true)];
  const data = base({ items: [item], questions });
  const result = finishItem(data, item, { changes: { treatmentCost: 100, medicineCost: null, advice: '가짜 말' }, today: '2026-12-27', createId: () => 'n' });
  assert.deepEqual(result.data.questions.map(({ id }) => id), ['2', '3']);
  assert.deepEqual(result.data.items.map(({ advice }) => advice), ['가짜 말', ''], '들은 말은 다음 회차로 넘어가지 않는다');
  assert.equal(validateData(result.data), null);
  assert.deepEqual(undoCompleteAndAdded(result.data, 'v', null, item, false, result.taken).data, data);
  assert.deepEqual(data.questions, questions);
});

test('들은 말은 다녀온 방문의 것을 최근 순서로 보여주고, 칸이 없던 수정에서는 그대로 둔다', () => {
  const done = (id, clinicId, date, advice) => visit(id, clinicId, date, { completedAt: date, advice });
  const data = base({ items: [done('1', 'a', '2026-10-01', '처음'), done('2', 'a', '2026-12-01', '나중'), done('3', 'a', '2026-11-01', ' '), done('4', 'b', '2026-12-02', '다른 곳'), visit('6', 'a', '2027-02-01'), visit('5', 'a', '2027-01-01')] });
  assert.deepEqual(pastAdvice(data, 'a'), [{ id: '2', date: '2026-12-01', advice: '나중' }, { id: '1', date: '2026-10-01', advice: '처음' }]);
  assert.equal(nextVisit(data, 'a').id, '5');
  assert.equal(nextVisit(data, 'b'), null);
  const fields = { type: 'visit', clinicId: 'a', title: '', dueDate: '2026-10-01', time: null, repeat: null, memo: '', sensitive: false };
  assert.equal(updateItem(data, '1', fields).data.items[0].advice, '처음');
  assert.equal(updateItem(data, '1', { ...fields, advice: '' }).data.items[0].advice, '');
});

test('병원을 지우면 물어볼 것도 지우고 함께 되돌린다', () => {
  const data = base({ questions: [question('1', 'a'), question('2', 'b')] });
  const removed = clinicCatalog.remove(data, 'b');
  assert.deepEqual(clinicQuestions(removed.data, 'b'), []);
  assert.equal(validateData(removed.data), null);
  assert.deepEqual(clinicCatalog.restore(removed.data, removed).data, data);
});
