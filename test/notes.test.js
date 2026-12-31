import test from 'node:test';
import assert from 'node:assert/strict';
import { parseBackup } from '../js/rules/backup.js';
import { emptyData, validateData } from '../js/rules/items.js';
import { addNote, findNotes, noteLength, noteMonths, parseNote, removeNote, restoreNotes, updateNote } from '../js/rules/notes.js';

const TODAY = '2026-12-27';
const make = (...rows) => rows.reduce((data, [id, kind, date, text]) => addNote(data, { kind, date, text }, id).data, emptyData());
const ids = (notes) => notes.map(({ id }) => id);

test('짧은 메모의 입력을 검사한다', () => {
  assert.deepEqual(parseNote({ kind: 'diary', date: TODAY, text: ' 예시 산책\n편했다 ' }, TODAY).fields, { kind: 'diary', date: TODAY, text: '예시 산책\n편했다' });
  const names = (values) => Object.keys(parseNote({ kind: 'idea', date: TODAY, text: '예시', ...values }, TODAY).errors);
  assert.deepEqual([names({ text: ' \n ' }), names({ kind: '' }), names({ date: '' }), names({ date: '2026-12-28' })], [['text'], ['kind'], ['date'], ['date']]);
  assert.equal(parseNote({ kind: 'idea', date: TODAY, text: '가'.repeat(200) }, TODAY).ok, true);
  assert.ok(parseNote({ kind: 'idea', date: TODAY, text: '가'.repeat(203) }, TODAY).errors.text.includes('3자를 줄여'));
  assert.equal(noteLength(' 🙂🙂 '), 2);
});

test('최근 것부터 보이고 구분과 낱말로 고른다', () => {
  const data = make(['a', 'diary', '2026-12-20', '예시 산책을 했다'], ['b', 'idea', '2026-12-25', '예시 선반 바꾸기'], ['c', 'diary', '2026-12-25', 'Memo 예시']);
  const find = (kind, query = '') => ids(findNotes(data.notes, { kind, query }));
  assert.deepEqual([find('all'), find('diary'), find('idea')], [['c', 'b', 'a'], ['c', 'a'], ['b']]);
  assert.deepEqual([find('all', '산책 예시'), find('all', 'memo'), find('idea', '산책'), find('all', '없는 말')], [['a'], ['c'], [], []]);
  assert.equal(validateData(data), null);
  // 달마다 넘겨 본다.
  const more = make(['x', 'diary', '2026-10-03', '예시'], ['y', 'idea', '2026-12-01', '예시']).notes;
  assert.deepEqual([ids(findNotes(more, { kind: 'all', query: '', month: '2026-12' })), ids(findNotes(more, { kind: 'diary', query: '', month: '2026-12' }))], [['y'], []]);
  assert.deepEqual([noteMonths(more, '2027-01-02'), noteMonths([], TODAY)], [{ first: '2026-10', last: '2027-01', latest: '2026-12' }, { first: '2026-12', last: '2026-12', latest: '2026-12' }]);
});

test('고치고 지우고 되돌린다', () => {
  const data = make(['a', 'diary', '2026-12-20', '예시']);
  const changed = updateNote(data, 'a', { kind: 'idea', date: TODAY, text: '고친 예시' }).data;
  assert.deepEqual(changed.notes, [{ id: 'a', kind: 'idea', date: TODAY, text: '고친 예시' }]);
  const removed = removeNote(data, 'a').data;
  assert.deepEqual(restoreNotes(removed, data.notes, removed.notes).data, data);
  assert.equal(restoreNotes(changed, data.notes, removed.notes).error.code, 'changed');
  for (const result of [updateNote(data, 'x', {}), removeNote(data, 'x')]) assert.equal(result.error.code, 'not-found');
});

test('저장 형식 24를 읽고, 잘못된 메모는 거부한다', () => {
  const { notes, ...before } = emptyData();
  assert.deepEqual(notes, []);
  assert.deepEqual(parseBackup(JSON.stringify({ ...before, schemaVersion: 24 })).data, emptyData());
  const [note] = make(['a', 'diary', TODAY, '예시']).notes;
  for (const patch of [{ kind: 'x' }, { date: '2026-02-30' }, { text: ' ' }, { text: '가'.repeat(201) }, { extra: 1 }]) assert.equal(typeof validateData({ ...emptyData(), notes: [{ ...note, ...patch }] }), 'string', JSON.stringify(patch));
});
