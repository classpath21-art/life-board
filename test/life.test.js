import test from 'node:test';
import assert from 'node:assert/strict';
import { parseBackup } from '../js/rules/backup.js';
import { buildItem } from '../js/rules/changes.js';
import { completeItem, undoComplete } from '../js/rules/completion.js';
import { buildFlow } from '../js/rules/flow.js';
import { parseForm } from '../js/rules/form.js';
import { createItem, emptyData, validateData } from '../js/rules/items.js';
import { findSameLife, lifeKindCatalog, parseLifeKind, similarKind, upcoming } from '../js/rules/life.js';
import { filterItems, groupBoard, hasLife } from '../js/rules/lists.js';
import { itemTitle } from '../js/rules/names.js';

const TODAY = '2026-12-27';
const life = (id, lifeKindId, dueDate, extra = {}) => createItem({ type: 'life', lifeKindId, title: '', dueDate, repeat: null, ...extra }, id);
const withItems = (...items) => ({ ...emptyData(), items });
const values = (extra) => ({ type: 'life', title: ' 예시 가족 ', lifeKindId: 'birthday', dueDate: '2027-03-09', time: '', repeat: 'yearly', months: '', memo: '예시 메모', sensitive: false, ...extra });

test('생활 일정을 만들고 이름은 종류와 누구·무엇으로 보여준다', () => {
  const { fields } = parseForm(values(), TODAY);
  const item = buildItem(fields);
  const data = withItems(item);
  assert.equal(validateData(data), null);
  assert.deepEqual([item.title, item.time, item.memo, item.repeat], ['예시 가족', null, '예시 메모', { kind: 'yearly', anchorDate: '2027-03-09' }]);
  assert.equal(itemTitle(item, data), '생일 · 예시 가족');
  assert.equal(itemTitle({ ...item, title: '' }, data), '생일');
  // 종류의 이름을 고치면 등록해 둔 것도 바뀐다.
  const renamed = lifeKindCatalog.update(data, 'birthday', { group: 'family', name: '생신', aliases: [] }).data;
  assert.equal(itemTitle(item, renamed), '생신 · 예시 가족');
  assert.deepEqual(Object.keys(parseForm(values({ lifeKindId: '', dueDate: '' }), TODAY).errors), ['lifeKindId', 'dueDate']);
  assert.deepEqual(Object.keys(parseForm(values({ timeIncomplete: true }), TODAY).errors), ['time']);
});

test('뜻이 같은 종류를 알려 주고, 한 번 더 누르면 만든다', () => {
  const kinds = emptyData().lifeKinds;
  for (const [name, same] of [['생신', '생일'], [' 필터 교체', '필터·소모품 교체'], ['약속', '모임·약속'], ['차량 검사', '자동차 검사'], ['생일', '생일']]) assert.equal(similarKind(kinds, name)?.name, same, name);
  assert.equal(similarKind(kinds, '여행'), null);
  const first = parseLifeKind({ name: '생신', group: 'family' }, kinds);
  assert.deepEqual([first.ok, first.isSimilar, first.errors.name.includes('생일이 이미 있습니다')], [false, true, true]);
  assert.deepEqual(parseLifeKind({ name: '생신', group: 'family' }, kinds, null, '생신').fields, { name: '생신', group: 'family', aliases: [] });
  // 생일의 이름을 생신으로 고치는 것은 막지 않는다. 이름을 바꾼 뒤에는 생일을 또 만들지 않게 한다.
  assert.equal(parseLifeKind({ name: '생신', group: 'family' }, kinds, 'birthday').ok, true);
  assert.equal(similarKind([{ id: 'birthday', group: 'family', name: '생신', aliases: [] }], '생일').name, '생신');
  assert.deepEqual(Object.keys(parseLifeKind({ name: ' ', group: '' }, kinds).errors), ['name', 'group']);
  assert.equal(lifeKindCatalog.add(emptyData(), { name: '생일', group: 'home', aliases: [] }).error.code, 'duplicate-name');
});

test('쓰는 종류는 지우지 않는다', () => {
  const data = withItems(life('a', 'birthday', TODAY));
  assert.equal(lifeKindCatalog.remove(data, 'birthday').error.code, 'in-use');
  assert.equal(lifeKindCatalog.remove(data, 'memorial').ok, true);
});

test('지난 날짜로 적은 매년 일정은 다음 날로 옮긴다', () => {
  const yearly = (date) => upcoming(life('a', 'birthday', date, { repeat: { kind: 'yearly' } }), TODAY);
  assert.deepEqual([yearly('1950-03-09').dueDate, yearly('1950-12-27').dueDate, yearly('2027-01-05').dueDate], ['2027-03-09', TODAY, '2027-01-05']);
  assert.equal(yearly('1950-03-09').repeat.anchorDate, '1950-03-09');
  assert.equal(validateData(withItems(yearly('1952-02-29'))), null);
  // 다른 반복은 지난 것을 확인해야 한다.
  assert.equal(upcoming(life('a', 'supplies', '2026-11-01', { repeat: { kind: 'monthly' } }), TODAY).dueDate, '2026-11-01');
  assert.equal(upcoming(life('a', 'repair', '2026-11-01'), TODAY).dueDate, '2026-11-01');
});

test('하면 다음 회차를 만들고 메모를 이어받으며, 취소하면 지운다', () => {
  const data = withItems(life('a', 'supplies', TODAY, { title: '예시 필터', memo: '예시 규격', repeat: { kind: 'everyNMonths', months: 6 } }));
  const done = completeItem(data, 'a', { today: TODAY, createId: () => 'b' }).data;
  assert.deepEqual([done.items[1].dueDate, done.items[1].memo, done.items[1].title, done.items[1].completedAt], ['2027-06-27', '예시 규격', '예시 필터', null]);
  assert.equal(validateData(done), null);
  assert.deepEqual(undoComplete(done, 'a').data, data);
});

test('현황판과 목록, 흐름에서 생활만, 병원·약·납부만 고른다', () => {
  const visit = createItem({ type: 'visit', clinicId: 'c', dueDate: TODAY }, 'v');
  const data = { ...withItems(life('late', 'papers', '2026-12-20'), life('far', 'birthday', '2027-03-09', { title: '예시 가족' }), visit),
    clinics: [{ id: 'c', name: '예시 의원', phone: '', address: '', aliases: [], memo: '', sensitive: false }] };
  const ids = (list) => list.map(({ id }) => id);
  const { groups } = groupBoard(data.items, TODAY);
  assert.deepEqual([ids(groups.overdue), ids(groups.today), ids(groups.lives)], [['late'], ['v'], ['far']]);
  const find = (type, query = '', state = 'active') => ids(filterItems(data, { type, query, state }, TODAY));
  assert.deepEqual([find('all'), find('care'), find('life')], [['v', 'far'], ['v'], ['far']]);
  // 비슷한 말로도 찾는다.
  assert.deepEqual([find('all', '생신'), find('all', '예시 가족'), find('all', '제사')], [['far'], ['far'], []]);
  assert.deepEqual([hasLife(data.items), hasLife([visit])], [true, false]);
  const flow = (scope) => { const { visits, lives } = buildFlow(data, TODAY, scope); return [visits.length, lives.map(({ name }) => name)]; };
  assert.deepEqual([flow('all'), flow('care'), flow('life')], [[1, ['서류·신고', '생일 · 예시 가족']], [1, []], [0, ['서류·신고', '생일 · 예시 가족']]]);
});

test('같은 일정을 두 번 넣지 않게 찾는다', () => {
  const data = withItems(life('a', 'birthday', TODAY, { title: '예시 가족' }));
  assert.equal(findSameLife(data, life('b', 'birthday', TODAY, { title: '예시 가족' })).id, 'a');
  assert.equal(findSameLife(data, life('b', 'birthday', TODAY, { title: '다른 가족' })), null);
});

test('저장 형식 23을 읽고, 잘못된 생활 일정과 종류는 거부한다', () => {
  const { lifeKinds, ...before } = emptyData();
  assert.deepEqual(parseBackup(JSON.stringify({ ...before, schemaVersion: 23 })).data, emptyData());
  const item = life('a', 'birthday', TODAY);
  for (const patch of [{ lifeKindId: null }, { lifeKindId: 'none' }, { time: '25:00' }, { payeeId: 'x' }]) assert.equal(typeof validateData(withItems({ ...item, ...patch })), 'string', JSON.stringify(patch));
  for (const patch of [{ name: ' ' }, { group: 'x' }, { extra: 1 }]) assert.equal(typeof validateData({ ...emptyData(), lifeKinds: [{ ...lifeKinds[0], ...patch }] }), 'string', JSON.stringify(patch));
});
