import test from 'node:test';
import assert from 'node:assert/strict';
import { parseBackup } from '../js/rules/backup.js';
import { createItem, emptyData, validateData } from '../js/rules/items.js';
import { addNote, canBeOuting, findNotes, noteLength, noteMonths, parseNote, outingFrom, outingOf, removeNote, restoreNotes, updateNote } from '../js/rules/notes.js';

const TODAY = '2026-12-27';
const make = (...rows) => rows.reduce((data, [id, kind, date, text, place = null, photoId = null, itemId = null]) => addNote(data, { kind, date, text, place, photoId, itemId }, id).data, emptyData());
const ids = (notes) => notes.map(({ id }) => id);

test('짧은 메모의 입력을 검사한다', () => {
  assert.deepEqual(parseNote({ kind: 'diary', date: TODAY, text: ' 예시 산책\n편했다 ' }, TODAY).fields, { kind: 'diary', date: TODAY, text: '예시 산책\n편했다', place: null, photoId: null, itemId: null });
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
  assert.deepEqual([ids(findNotes(more, { kind: 'all', query: '', period: '2026-12' })), ids(findNotes(more, { kind: 'diary', query: '', period: '2026-12' }))], [['y'], []]);
  assert.deepEqual([noteMonths(more, '2027-01-02'), noteMonths([], TODAY)], [{ first: '2026-10', last: '2027-01', latest: '2026-12' }, { first: '2026-12', last: '2026-12', latest: '2026-12' }]);
});

test('고치고 지우고 되돌린다', () => {
  const data = make(['a', 'diary', '2026-12-20', '예시']);
  const changed = updateNote(data, 'a', { kind: 'idea', date: TODAY, text: '고친 예시' }).data;
  assert.deepEqual(changed.notes, [{ id: 'a', kind: 'idea', date: TODAY, text: '고친 예시', place: null, photoId: null, itemId: null }]);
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

test('나들이는 간 곳이 있어야 하고 느낀 점은 비울 수 있으며, 해마다 간 곳으로도 찾는다', () => {
  const parse = (values) => parseNote({ kind: 'outing', date: TODAY, text: '', place: ' 예시 산 ', photoId: 'p', ...values }, TODAY);
  assert.deepEqual(parse({}).fields, { kind: 'outing', date: TODAY, text: '', place: '예시 산', photoId: 'p', itemId: null });
  assert.deepEqual([Object.keys(parse({ place: ' ' }).errors), Object.keys(parse({ place: '가'.repeat(41) }).errors)], [['place'], ['place']]);
  // 나들이가 아니면 간 곳과 사진을 버린다.
  assert.deepEqual(parse({ kind: 'diary', text: '예시' }).fields, { kind: 'diary', date: TODAY, text: '예시', place: null, photoId: null, itemId: null });
  const data = make(['a', 'outing', '2026-05-03', '', '예시 산', 'p'], ['b', 'outing', '2025-08-15', '좋았다', '가짜 바닷가'], ['c', 'diary', '2026-05-04', '예시 산책']);
  assert.equal(validateData(data), null);
  const find = (kind, query, period) => ids(findNotes(data.notes, { kind, query, period }));
  assert.deepEqual([find('outing', '', '2026'), find('outing', '', '2025'), find('all', '바닷가', null), find('all', '산', null)], [['a'], ['b'], ['b'], ['c', 'a']]);
  for (const patch of [{ place: null }, { place: ' ' }, { place: '가'.repeat(41) }, { photoId: '' }, { kind: 'diary' }]) assert.equal(typeof validateData({ ...data, notes: [{ ...data.notes[0], ...patch }] }), 'string', JSON.stringify(patch));
});

test('저장 형식 28의 메모에 간 곳과 사진의 자리를 더한다', () => {
  const data = make(['a', 'diary', TODAY, '예시']);
  const { place, photoId, itemId, ...old } = data.notes[0];
  assert.deepEqual(parseBackup(JSON.stringify({ ...data, schemaVersion: 28, notes: [old] })).data, data);
});

test('다녀온 곳인 생활 일정만 나들이로 이어 적고, 적은 것을 다시 찾는다', () => {
  const kind = (id, group, name) => ({ id, group, name, aliases: [] });
  const data = { ...emptyData(), lifeKinds: [...emptyData().lifeKinds, kind('art', 'other', '미술관'), kind('own', 'family', '예시 모임터'), kind('plant', 'home', '화분 물 주기'), kind('garden', 'home', '예시 수목원')] };
  const life = (lifeKindId, patch) => createItem({ type: 'life', lifeKindId, dueDate: '2026-12-20', ...patch }, 'x');
  const can = (...values) => canBeOuting(data, life(...values));
  assert.deepEqual(['art', 'own', 'garden', 'plant', 'birthday', 'meeting', 'papers', 'car-care', '없음'].map((id) => can(id)), [true, true, true, false, false, false, false, false, false]);
  assert.deepEqual([can('meeting', { title: '예시 박물관' }), can('art', { sensitive: true }), canBeOuting(data, { ...life('art'), type: 'visit' })], [true, false, false]);
  const from = (patch) => { const { place, date } = outingFrom(data, life('art', patch), TODAY); return [place, date]; };
  assert.deepEqual([from({ title: '예시 전시' }), from({}), from({ dueDate: '2027-01-05' })], [['예시 전시', '2026-12-20'], ['미술관', '2026-12-20'], ['미술관', TODAY]]);
  const { fields } = parseNote(outingFrom(data, life('art'), TODAY), TODAY);
  const written = addNote(data, fields, 'n').data;
  assert.deepEqual([validateData(written), outingOf(written, 'x').id, outingOf(data, 'x')], [null, 'n', null]);
});
