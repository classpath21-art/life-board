import test from 'node:test';
import assert from 'node:assert/strict';
import { parseBackup } from '../js/rules/backup.js';
import { emptyData, validateData } from '../js/rules/items.js';
import {
  LAB_GROUPS, addLab, customTests, labChange, labSeries, labTestNames, likelyClinic, parseLab, parseLabRange, parseLabTest, plotLab, removeLab, restoreLab, setLabRange, setLabTests, shownTests, updateLab,
} from '../js/rules/labs.js';

const TODAY = '2026-12-27';
const clinic = { id: 'a', name: '가짜 의원', phone: null, address: null, aliases: [], memo: '', sensitive: false };
const picked = setLabTests({ ...emptyData(), clinics: [clinic] }, ['hba1c', 'ldl', 'own'], [{ id: 'own', name: '가짜 검사', unit: '' }]).data;
const sheet = (date, values, clinicId = 'a') => ({ date, clinicId, values });
const add = (data, id, ...fields) => addLab(data, sheet(...fields), id).data;
const data = add(add(add(picked, 'l1', '2026-01-14', { hba1c: 7.2, own: 3 }), 'l2', '2026-12-05', { hba1c: 6.4, ldl: 98 }), 'l3', '2026-09-02', { hba1c: 6.7 }, null);
const ids = (tests) => tests.map(({ id }) => id);

test('버전 21 데이터에 검사 항목과 결과지를 더한다', () => {
  const { labTests, labs, ...rest } = emptyData();
  const before = { ...rest, schemaVersion: 21 };
  assert.deepEqual(parseBackup(JSON.stringify(before)).data, emptyData());
});

test('살펴볼 항목은 결과지의 순서로 두고, 빼도 결과는 남긴다', () => {
  assert.equal(new Set(LAB_GROUPS.flatMap(({ tests }) => ids(tests))).size, 11);
  assert.equal(validateData(data), null);
  assert.deepEqual(ids(shownTests(data)), ['hba1c', 'ldl', 'own']);
  const fewer = setLabTests(data, ['ldl']).data;
  assert.equal(validateData(fewer), null);
  assert.deepEqual([ids(shownTests(fewer)), ids(fewer.labTests), fewer.labs], [['ldl'], ['hba1c', 'ldl', 'own'], data.labs]);
  assert.deepEqual(setLabTests(fewer, ['hba1c', 'ldl', 'own']).data, data);
  // 직접 더했다가 한 번도 적지 않은 항목은 빼면 없어진다.
  assert.deepEqual(customTests(setLabTests(picked, ['ldl']).data), []);
  // 범위는 항목을 다시 정해도 남는다.
  const ranged = setLabRange(data, 'ldl', { min: null, max: 130 }).data;
  assert.deepEqual(setLabTests(ranged, ['ldl']).data.labTests.find(({ id }) => id === 'ldl').range, { min: null, max: 130 });
});

test('직접 더하는 항목의 이름을 검사한다', () => {
  assert.deepEqual(parseLabTest({ name: ' 요산 ', unit: ' mg/dL ' }, labTestNames(data)).fields, { name: '요산', unit: 'mg/dL' });
  for (const name of ['', '  ', 'AST', '가짜 검사']) assert.ok(parseLabTest({ name, unit: '' }, labTestNames(data)).errors.name);
});

test('결과지 한 장의 숫자를 읽는다', () => {
  const tests = shownTests(data);
  const base = { date: '2026-12-20', clinicId: '', hba1c: '', ldl: '', own: '' };
  assert.deepEqual(parseLab({ ...base, hba1c: ' 6.4 ', own: '1,200' }, tests, TODAY).fields, { date: '2026-12-20', clinicId: null, values: { hba1c: 6.4, own: 1200 } });
  assert.deepEqual(parseLab({ ...base, ldl: '0' }, tests, TODAY).fields.values, { ldl: 0 });
  assert.deepEqual(Object.keys(parseLab(base, tests, TODAY).errors), ['hba1c']);
  for (const text of ['6.', '.5', '6,4.1.1', '-1', '육', '1234567', '1.2345', '100001', '<5']) assert.ok(parseLab({ ...base, ldl: text }, tests, TODAY).errors.ldl, text);
  for (const date of ['', '2026-12-28', '2026-02-30']) assert.ok(parseLab({ ...base, date, ldl: '1' }, tests, TODAY).errors.date);
});

test('항목마다 최근 결과부터 보고 지난번과 견준다', () => {
  assert.deepEqual(labSeries(data, 'hba1c').map(({ lab, value }) => [lab.id, value]), [['l2', 6.4], ['l3', 6.7], ['l1', 7.2]]);
  assert.deepEqual(labSeries(add(data, 'l4', '2026-12-05', { hba1c: 6.5 }), 'hba1c')[0].lab.id, 'l4');
  assert.deepEqual([labChange(6.4, 6.7), labChange(7.2, 6.75), labChange(98, 112), labChange(1, 1)], [-0.3, 0.45, -14, 0]);
  assert.equal(likelyClinic(data, TODAY), 'a');
  assert.equal(likelyClinic(picked, TODAY), null);
  assert.equal(likelyClinic({ ...data, clinics: [] }, TODAY), null);
});

test('결과지를 고치고 지우고 되돌린다', () => {
  const changed = updateLab(data, 'l2', sheet('2026-12-06', { hba1c: 6.3 }));
  assert.equal(validateData(changed.data), null);
  const { id, ...before } = changed.previous;
  assert.deepEqual(updateLab(changed.data, id, before).data, data);
  const removed = removeLab(data, 'l1');
  assert.deepEqual(restoreLab(removed.data, removed).data, data);
  assert.equal(restoreLab(data, removed).changed, false);
  assert.deepEqual([updateLab(data, 'x', {}).error.code, removeLab(data, 'x').error.code], ['not-found', 'not-found']);
  // 병원을 지워도 결과지는 남는다.
  assert.equal(validateData({ ...data, clinics: [] }), null);
});

test('결과지의 범위는 한쪽만 적을 수 있다', () => {
  assert.deepEqual(parseLabRange({ min: '60', max: '' }).fields.range, { min: 60, max: null });
  assert.deepEqual(parseLabRange({ min: '', max: '6.5' }).fields.range, { min: null, max: 6.5 });
  assert.deepEqual(parseLabRange({ min: '', max: '' }).fields.range, null);
  for (const [min, max] of [['5', '5'], ['7', '6'], ['가', '6']]) assert.equal(parseLabRange({ min, max }).ok, false);
  const { data: ranged, previous } = setLabRange(data, 'hba1c', { min: null, max: 6.5 });
  assert.equal(validateData(ranged), null);
  assert.deepEqual(setLabRange(ranged, 'hba1c', previous).data, data);
  assert.equal(setLabRange(data, 'x', null).error.code, 'not-found');
});

test('그래프는 날짜의 간격대로 놓고 범위가 보이게 한다', () => {
  const series = labSeries(data, 'hba1c');
  const { points, band } = plotLab(series, { min: null, max: 6.5 });
  assert.deepEqual([points[0].x, points.at(-1).x], [0, 1]);
  assert.ok(points[1].x > 0.6 && points[1].x < 0.8);
  assert.ok(points[0].y > points[1].y && points[1].y > band.max && band.max > points[2].y);
  assert.equal(band.min, 0);
  assert.equal(plotLab(series, { min: 60, max: null }).band.max, 1);
  assert.equal(plotLab(series, null).band, null);
  // 값이 모두 같거나 같은 날뿐이어도 자리가 정해진다.
  for (const one of plotLab([series[0], series[0]], null).points) assert.ok(Number.isFinite(one.x) && one.y > 0 && one.y < 1);
});

test('잘못된 검사 결과는 거부한다', () => {
  const [lab] = data.labs;
  const [first, ...others] = data.labTests;
  for (const patch of [{ id: '' }, { date: '2026-02-30' }, { clinicId: '' }, { values: {} }, { values: { hba1c: -1 } }, { values: { hba1c: '6.4' } }, { values: { 없음: 1 } }, { values: null }, { extra: 1 }]) {
    assert.equal(typeof validateData({ ...data, labs: [{ ...lab, ...patch }] }), 'string', JSON.stringify(patch));
  }
  for (const patch of [{ name: '' }, { unit: null }, { isShown: 1 }, { range: {} }, { range: { min: null, max: null } }, { range: { min: 5, max: 4 } }, { extra: 1 }]) {
    assert.equal(typeof validateData({ ...data, labTests: [{ ...first, ...patch }, ...others] }), 'string', JSON.stringify(patch));
  }
  assert.equal(typeof validateData({ ...data, labTests: [first, ...data.labTests] }), 'string');
});
