// 혈압과 혈당: 입력 검사, 저장, 평균, 참고 범위, 그래프 자리.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseBackup, serializeBackup } from '../js/rules/backup.js';
import { finishItem, undoCompleteAndAdded } from '../js/rules/changes.js';
import { undoComplete } from '../js/rules/completion.js';
import { createItem, emptyData, upgradeData, validateData } from '../js/rules/items.js';
import {
  BASE_RANGES, addMeasures, compareVisit, hasVisitMeasures, homeMeasures, measuresIn, measuresOf, parseMeasure, parseRanges, parseVisitMeasures, plotCompare, plotMeasures, rangeOf, removeMeasure, restoreMeasure, setRanges, summarize, updateMeasure, visitMoment, visitedClinics,
} from '../js/rules/measures.js';
import { MEASURE_PLACE_KEY, createStore } from '../js/storage/store.js';

const TODAY = '2026-12-27';
const pressure = (id, date, high, low, extra = {}) => ({ id, kind: 'pressure', date, time: '07:40', place: 'home', high, low, pulse: null, memo: '', ...extra });
const sugar = (id, date, value, extra = {}) => ({ id, kind: 'sugar', date, time: '07:30', place: 'home', value, timing: 'before', memo: '', ...extra });
const dataWith = (...measures) => ({ ...emptyData(), measures });
const form = (values) => ({ high: '128', low: '82', pulse: '', value: '108', timing: 'before', place: 'home', date: TODAY, time: '07:40', memo: '', ...values });

test('버전 18 데이터에 빈 기록과 참고 범위를 더한다', () => {
  const { measures, measureRanges, ...old } = emptyData();
  const before = { ...old, schemaVersion: 18 };
  const data = upgradeData(before);
  assert.equal(before.schemaVersion, 18);
  assert.equal(validateData(data), null);
  assert.deepEqual(data, emptyData());
});

test('숫자만 적으면 기록이 되고, 잘못된 칸마다 까닭을 알린다', () => {
  assert.deepEqual(parseMeasure('pressure', form({ pulse: ' 70 ', memo: ' 가짜 메모 ' }), TODAY).fields,
    { kind: 'pressure', date: TODAY, time: '07:40', place: 'home', high: 128, low: 82, pulse: 70, memo: '가짜 메모' });
  assert.deepEqual(parseMeasure('sugar', form({ time: '' }), TODAY).fields, { kind: 'sugar', date: TODAY, time: null, place: 'home', value: 108, timing: 'before', memo: '' });
  const wrong = (kind, values) => Object.keys(parseMeasure(kind, form(values), TODAY).errors ?? {});
  assert.deepEqual(wrong('pressure', { high: '', low: '' }), ['high', 'low']);
  assert.deepEqual(wrong('pressure', { high: '82', low: '128' }), ['low']);
  for (const high of ['1280', '49', '12a', '-120', '120.5']) assert.deepEqual(wrong('pressure', { high }), ['high'], high);
  assert.deepEqual(wrong('pressure', { pulse: '1' }), ['pulse']);
  assert.deepEqual(wrong('pressure', { date: '2026-12-28' }), ['date']);
  assert.deepEqual(wrong('pressure', { date: '', timeIncomplete: true }), ['date', 'time']);
  assert.deepEqual(wrong('sugar', { value: '' }), ['value']);
  assert.deepEqual(wrong('sugar', { value: '601' }), ['value']);
});

test('넣고, 고치고, 지우고, 되돌리며 백업에도 남긴다', () => {
  const data = dataWith(pressure('a', '2026-12-26', 130, 84));
  const { data: added, added: [entry] } = addMeasures(data, [parseMeasure('sugar', form(), TODAY).fields], () => 'b');
  assert.equal(data.measures.length, 1);
  assert.equal(validateData(added), null);
  assert.deepEqual(parseBackup(serializeBackup(added)).data, added);
  assert.equal(entry.id, 'b');
  const changed = updateMeasure(added, 'a', parseMeasure('pressure', form(), TODAY).fields);
  assert.equal(changed.data.measures[0].high, 128);
  assert.deepEqual(updateMeasure(changed.data, 'a', changed.previous).data, added);
  const removed = removeMeasure(added, 'a');
  assert.deepEqual(removed.data.measures, [entry]);
  assert.deepEqual(restoreMeasure(removed.data, removed).data, added);
  assert.equal(restoreMeasure(added, removed).changed, false);
  assert.equal(removeMeasure(added, 'x').error.code, 'not-found');
  assert.equal(updateMeasure(added, 'x', {}).error.code, 'not-found');
});

test('형식이 잘못된 기록과 범위를 받지 않는다', () => {
  const good = pressure('a', TODAY, 128, 82);
  for (const entry of [null, { ...good, kind: 'x' }, { ...good, kind: 'toString' }, { ...good, extra: 1 }, { ...good, low: 130 }, { ...good, high: 128.5 }, { ...good, place: 'x' }, { ...good, date: '2026-13-01' },
    { ...good, time: '25:00' }, { ...good, pulse: 0 }, { ...good, memo: null }, sugar('s', TODAY, 0), sugar('s', TODAY, 100, { timing: 'x' })]) {
    assert.ok(validateData(dataWith(entry)), JSON.stringify(entry));
  }
  assert.ok(validateData(dataWith(good, good)));
  const ranges = (patch) => validateData({ ...emptyData(), measureRanges: { ...emptyData().measureRanges, ...patch } });
  assert.equal(ranges({ high: { min: null, max: 130 }, after: { min: 90, max: 180 } }), null);
  for (const patch of [{ high: { min: 130, max: 120 } }, { high: { max: 130 } }, { high: { min: null, max: null } }, { high: 1 }, { other: null }]) assert.ok(ranges(patch), JSON.stringify(patch));
});

test('오늘까지의 기간에서 고른 곳의 평균과 최저, 최고를 낸다', () => {
  const data = dataWith(
    pressure('old', '2026-12-20', 160, 100), pressure('edge', '2026-12-21', 121, 80), pressure('clinic', '2026-12-26', 140, 90, { place: 'clinic' }),
    pressure('late', TODAY, 130, 83, { time: '21:00' }), pressure('early', TODAY, 128, 82), pressure('blank', TODAY, 126, 81, { time: null }), sugar('s', TODAY, 108), sugar('t', TODAY, 146, { timing: 'after' }),
  );
  assert.deepEqual(measuresOf(data, 'pressure').map(({ id }) => id), ['late', 'early', 'blank', 'clinic', 'edge', 'old']);
  const week = measuresIn(data, { kind: 'pressure', timing: 'before', days: 7 }, TODAY);
  assert.deepEqual(week.map(({ id }) => id), ['late', 'early', 'blank', 'clinic', 'edge']);
  assert.deepEqual(summarize(week, 'high', 'home'), { count: 4, average: 126, min: 121, max: 130 });
  assert.deepEqual(summarize(week, 'high', 'clinic'), { count: 1, average: 140, min: 140, max: 140 });
  assert.equal(summarize(week, 'low', 'all').average, 83);
  assert.equal(summarize([], 'low', 'all'), null);
  assert.deepEqual(measuresIn(data, { kind: 'sugar', timing: 'after', days: 30 }, TODAY).map(({ id }) => id), ['t']);
});

test('의사가 알려 준 범위를 쓰고, 비우면 일반 성인의 범위로 돌아간다', () => {
  assert.deepEqual(rangeOf(emptyData(), 'high'), { min: 90, max: 120, isOwn: false });
  const parsed = parseRanges('pressure', { highMin: '', highMax: '130', lowMin: '', lowMax: '' });
  assert.deepEqual(parsed.fields, { high: { min: null, max: 130 }, low: null });
  const { data, previous } = setRanges(emptyData(), parsed.fields);
  assert.equal(validateData(data), null);
  assert.deepEqual(rangeOf(data, 'high'), { min: null, max: 130, isOwn: true });
  assert.deepEqual(rangeOf(data, 'low'), { ...BASE_RANGES.low, isOwn: false });
  assert.deepEqual(setRanges(data, previous).data, emptyData());
  assert.deepEqual(Object.keys(parseRanges('sugar', { beforeMin: '80', beforeMax: '', afterMin: '180', afterMax: '90' }).errors), ['beforeMax', 'afterMax']);
});

test('그래프는 날짜 자리에 놓고, 잰 것과 참고 범위가 모두 들어온다', () => {
  const entries = measuresIn(dataWith(pressure('a', '2026-12-21', 140, 90, { time: '00:00', place: 'clinic' }), pressure('b', TODAY, 80, 60, { time: null })), { kind: 'pressure', days: 7 }, TODAY);
  const { points, band } = plotMeasures(entries, 'high', { min: 90, max: 120 }, 7, TODAY);
  assert.deepEqual(points, [{ x: 0, y: 1, place: 'clinic' }, { x: 6.5 / 7, y: 0, place: 'home' }]);
  assert.deepEqual(band, { min: 1 / 6, max: 2 / 3 });
  assert.deepEqual(plotMeasures(entries.slice(0, 1), 'high', { min: null, max: 80 }, 7, TODAY).band, { min: 0, max: 1 });
});

test('방문을 기록하며 병원에서 잰 것을 함께 넣고, 되돌리면 함께 뺀다', () => {
  const read = (values) => parseVisitMeasures({ high: '', low: '', sugar: '', timing: 'after', ...values }, { date: TODAY, time: '10:30' });
  assert.deepEqual(read({}).fields, []);
  assert.deepEqual(Object.keys(read({ high: '138' }).errors), ['low']);
  assert.deepEqual(Object.keys(read({ sugar: '1' }).errors), ['sugar']);
  const { fields } = read({ high: '138', low: '89', sugar: '150' });
  assert.deepEqual(fields.map(({ kind, place, date, time }) => [kind, place, date, time]), [['pressure', 'clinic', TODAY, '10:30'], ['sugar', 'clinic', TODAY, '10:30']]);
  const clinic = { id: 'c', name: '가짜 의원', phone: null, address: null, aliases: [], memo: '', sensitive: false };
  const visit = createItem({ type: 'visit', clinicId: 'c', dueDate: TODAY }, 'v');
  const before = { ...emptyData(), clinics: [clinic], items: [visit] };
  const done = finishItem(before, visit, { today: TODAY, measures: fields });
  assert.equal(validateData(done.data), null);
  assert.equal(done.data.measures.length, 2);
  assert.deepEqual(undoCompleteAndAdded(done.data, 'v', null, visit, false, done.taken, done.measured).data, before);
  // 그 사이에 고친 것은 남긴다.
  const edited = updateMeasure(done.data, done.measured[0].id, { ...fields[0], high: 137 }).data;
  assert.deepEqual(undoCompleteAndAdded(edited, 'v', null, visit, false, done.taken, done.measured).data.measures.map(({ high }) => high), [137]);
});

test('혈압과 혈당 가운데 마지막에 고른 것을 기억하고 검사 수치는 기억하지 않는다', () => {
  const saved = new Map();
  const store = createStore({ getItem: (key) => saved.get(key) ?? null, setItem: (key, value) => saved.set(key, value), removeItem: (key) => saved.delete(key) });
  assert.equal(store.loadMeasureView(), 'pressure');
  store.saveMeasureView('sugar');
  assert.equal(store.loadMeasureView(), 'sugar');
  assert.equal(store.saveMeasureView('lab').ok, false);
  assert.equal(store.loadMeasureView(), 'sugar');
  saved.set('lifeboard:measure-view', 'x');
  assert.equal(store.loadMeasureView(), 'pressure');
});

test('평균 낼 기록은 이 기기에 남고 처음에는 집이다', () => {
  const saved = new Map();
  const store = createStore({ getItem: (key) => saved.get(key) ?? null, setItem: (key, value) => saved.set(key, value), removeItem: (key) => saved.delete(key) });
  assert.equal(store.loadMeasurePlace(), 'home');
  assert.equal(store.saveMeasurePlace('all').ok, true);
  assert.equal(store.loadMeasurePlace(), 'all');
  assert.equal(store.saveMeasurePlace('x').error.code, 'invalid');
  saved.set(MEASURE_PLACE_KEY, 'x');
  assert.equal(store.loadMeasurePlace(), 'home');
});

test('병원에서는 집에서 잰 30일 평균과 7일의 아침, 저녁을 보여준다', () => {
  assert.deepEqual(homeMeasures(emptyData(), TODAY), []);
  assert.deepEqual(homeMeasures(dataWith(pressure('c', TODAY, 140, 90, { place: 'clinic' }), pressure('old', '2026-11-27', 150, 95)), TODAY), []);
  const [shown, ...rest] = homeMeasures(dataWith(
    pressure('a', TODAY, 128, 82), pressure('b', TODAY, 132, 85, { time: '11:59' }), pressure('noon', TODAY, 126, 80, { time: '12:00' }), pressure('blank', '2026-12-26', 120, 78, { time: null }),
    pressure('night', '2026-12-21', 134, 87, { time: '21:00' }), pressure('week', '2026-12-20', 140, 90), pressure('c', TODAY, 160, 99, { place: 'clinic' }), sugar('s', '2026-12-10', 146, { timing: 'after' }),
  ), TODAY);
  assert.equal(shown.name, 'pressure');
  assert.deepEqual(shown.totals[0], { count: 6, average: 130, min: 120, max: 140 });
  assert.equal(shown.last, TODAY);
  assert.deepEqual(shown.days, [{ date: TODAY, morning: [130, 84], evening: [126, 80] }, { date: '2026-12-21', morning: null, evening: [134, 87] }]);
  assert.deepEqual(rest.map(({ name, totals, days }) => [name, totals[0].average, days]), [['after', 146, []]]);
});

test('지난 방문 앞뒤로 집에서 잰 평균을 견준다', () => {
  const clinic = (id) => ({ id, name: `가짜 의원 ${id}`, phone: null, address: null, aliases: [], memo: '', sensitive: false });
  const visit = (id, clinicId, dueDate, completedAt = dueDate) => ({ ...createItem({ type: 'visit', clinicId, dueDate }, id), completedAt });
  const data = {
    ...dataWith(
      pressure('x', '2026-10-01', 170, 100), pressure('a', '2026-10-02', 140, 90), pressure('b', '2026-11-14', 136, 86), pressure('c', '2026-11-15', 130, 84), pressure('d', TODAY, 134, 85),
      pressure('e', '2026-12-01', 180, 110, { place: 'clinic' }), sugar('s', '2026-11-01', 120),
    ),
    clinics: [clinic('a'), clinic('b'), clinic('c')],
    items: [visit('1', 'a', '2026-10-01'), visit('2', 'a', '2026-11-14'), visit('3', 'a', '2026-12-30', null), visit('4', 'b', '2026-12-20')],
  };
  assert.equal(validateData(data), null);
  const visited = visitedClinics(data, TODAY);
  assert.deepEqual(visited.map(({ clinic: { id }, date, previous }) => [id, date, previous]), [['b', '2026-12-20', null], ['a', '2026-11-14', '2026-10-01']]);
  const result = compareVisit(data, { kind: 'pressure' }, visited[1], TODAY);
  assert.equal(result.from, '2026-10-02');
  assert.deepEqual(result.parts.map(({ key, before, after, change }) => [key, before.average, after.average, change]), [['high', 138, 132, -6], ['low', 88, 85, -3]]);
  assert.equal(result.isFew, true);
  // 앞 방문이 없으면 방문한 날까지 90일을 전으로 본다.
  assert.equal(compareVisit(data, { kind: 'pressure' }, visited[0], TODAY).from, '2026-09-22');
  const [part] = compareVisit(data, { kind: 'sugar', timing: 'before' }, visited[1], TODAY).parts;
  assert.deepEqual([part.before.count, part.after, part.change], [1, null, null]);
  assert.deepEqual(plotCompare({ before: { min: 130, average: 140, max: 150 }, after: { min: 100, average: 125, max: 140 } }, { min: 50, max: 100 }),
    { rows: [{ min: 0.8, average: 0.9, max: 1 }, { min: 0.5, average: 0.75, max: 0.9 }], band: { min: 0, max: 0.5 } });
});

test('일찍 다녀온 방문은 시간을 비우고, 취소했다가 다시 해도 같은 것을 두 번 넣지 않는다', () => {
  const clinic = { id: 'c', name: '가짜 의원', phone: null, address: null, aliases: [], memo: '', sensitive: false };
  const visit = createItem({ type: 'visit', clinicId: 'c', dueDate: TODAY, time: '10:30' }, 'v');
  assert.deepEqual(visitMoment(visit, TODAY), { date: TODAY, time: '10:30' });
  assert.deepEqual(visitMoment(visit, '2026-12-28'), { date: TODAY, time: '10:30' });
  assert.deepEqual(visitMoment(visit, '2026-12-20'), { date: '2026-12-20', time: null });

  const before = { ...emptyData(), clinics: [clinic], items: [visit] };
  const typed = (high) => parseVisitMeasures({ high, low: '80', sugar: '', timing: 'before' }, visitMoment(visit, TODAY)).fields;
  const done = finishItem(before, visit, { today: TODAY, measures: typed('130') });
  assert.equal(hasVisitMeasures(before, visit), false);
  const cancelled = undoComplete(done.data, 'v').data;
  assert.equal(hasVisitMeasures(cancelled, visit), true);
  const again = finishItem(cancelled, cancelled.items[0], { today: TODAY, measures: typed('130') });
  assert.deepEqual(again.data.measures, done.data.measures);
  // 새로 넣지 않은 것은 실행 취소해도 지우지 않는다.
  assert.deepEqual(undoCompleteAndAdded(again.data, 'v', null, cancelled.items[0], false, again.taken, again.measured).data.measures, done.data.measures);
  assert.equal(finishItem(cancelled, cancelled.items[0], { today: TODAY, measures: typed('131') }).data.measures.length, 2);
});
