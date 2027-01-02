import test from 'node:test';
import assert from 'node:assert/strict';
import { parseBackup } from '../js/rules/backup.js';
import { buildItem, updateItem } from '../js/rules/changes.js';
import { daysForMonths } from '../js/rules/dates.js';
import { parseForm } from '../js/rules/form.js';
import { createItem, emptyData, upgradeData, validateData, validateItem } from '../js/rules/items.js';
import { filterItems, recentItems } from '../js/rules/lists.js';
import { BACKUP_KEY, DATA_KEY, createStore } from '../js/storage/store.js';

const payee = { id: 'p', name: '가짜 납부', kindId: null, organization: null, method: null, varies: false, endDate: null, aliases: [], memo: '', sensitive: false };
const doseDefaults = { doseTimes: { morning: '08:00', noon: '12:30', evening: '19:00', bedtime: '22:00' }, doses: [], questions: [], measures: [], measureRanges: { high: null, low: null, before: null, after: null }, claims: [], labTests: [], labs: [], meterReadings: [], lifeKinds: [], notes: [], allergies: [], payees: [payee], payKinds: [], pensions: [], deposits: [] };

const values = (extra) => ({
  type: 'medicine', title: '가짜 약', startDate: '2026-11-14', clinicId: '', sensitive: false, memo: '',
  medicineId: 'x', periodUnit: 'days', days: '', periodMonths: '', ...extra,
});

// 1단계 형식 그대로의 데이터. 고치지 않는다.
const version1 = () => ({
  schemaVersion: 1,
  items: [
    { id: 'a', type: 'medicine', title: '가짜 약', dueDate: '2027-01-12', sensitive: true, memo: '메모', completedAt: null, nextId: null, startDate: '2026-11-14', days: 60 },
    { id: 'b', type: 'payment', title: '가짜 납부', dueDate: '2027-01-31', sensitive: false, memo: '', completedAt: null, nextId: null, amount: 1000, repeat: { kind: 'monthly', anchorDate: '2027-01-31' } },
  ],
});

test('개월은 달력의 실제 일수로 센다', () => {
  const cases = [
    ['2026-11-14', 2, 61], ['2026-12-19', 1, 31], ['2027-02-01', 1, 28], ['2028-02-01', 1, 29],
    ['2027-01-31', 1, 28], ['2028-01-31', 1, 29], ['2027-04-01', 1, 30], ['2026-12-01', 12, 365], ['2027-03-01', 12, 366],
  ];
  for (const [start, months, days] of cases) assert.equal(daysForMonths(start, months), days, `${start} ${months}개월`);
  assert.equal(daysForMonths('9999-12-01', 1), null);
});

test('기간을 일수나 개월로 입력한다', () => {
  const byDays = buildItem(parseForm(values({ days: '60', periodMonths: '9' })).fields);
  assert.deepEqual([byDays.days, byDays.months, byDays.dueDate, byDays.clinicId], [60, null, '2027-01-12', null]);
  const byMonths = buildItem(parseForm(values({ periodUnit: 'months', periodMonths: '2', clinicId: 'c' })).fields);
  assert.deepEqual([byMonths.days, byMonths.months, byMonths.dueDate, byMonths.clinicId], [61, 2, '2027-01-13', 'c']);
  assert.equal(validateItem(byDays) ?? validateItem(byMonths), null);
  for (const periodMonths of ['', '0', '1.5', '999999', '9'.repeat(400)]) {
    assert.ok(parseForm(values({ periodUnit: 'months', periodMonths })).errors.periodMonths, periodMonths);
  }
});

test('개월로 넣은 약의 시작일을 고치면 실제 일수를 다시 센다', () => {
  const item = buildItem(parseForm(values({ periodUnit: 'months', periodMonths: '1' })).fields);
  const { fields } = parseForm(values({ periodUnit: 'months', periodMonths: '1', startDate: '2027-02-01' }));
  const [changed] = updateItem({ schemaVersion: 28, ...doseDefaults, medicines: [], clinics: [], items: [item] }, item.id, fields).data.items;
  assert.deepEqual([item.days, changed.days, changed.dueDate], [30, 28, '2027-02-28']);
});

test('개월, 일수, 병원이 맞지 않으면 형식 오류다', () => {
  const item = createItem({ type: 'medicine', medicineId: 'x', startDate: '2026-11-14', months: 2, clinicId: 'c' });
  assert.equal(validateItem(item), null);
  for (const patch of [{ months: 1 }, { months: 0 }, { months: '2' }, { clinicId: '' }, { clinicId: 1 }, { medicineId: null }, { title: '가짜 약' }, { clinic: '가짜 의원' }]) {
    assert.ok(validateItem({ ...item, ...patch }), JSON.stringify(patch));
  }
});

test('예전 형식의 저장본과 백업 파일을 내용 그대로 바꿔 읽는다', () => {
  const [medicine, payment] = version1().items;
  const expected = { schemaVersion: 28, ...doseDefaults, payees: [{ ...payee, id: 'payee-1' }], payKinds: emptyData().payKinds, lifeKinds: emptyData().lifeKinds, medicines: [{ id: 'medicine-1', name: '가짜 약', condition: null, directions: null, manufacturer: null, effects: null, dosage: null, memo: '', slots: [], schedule: { kind: 'daily' }, look: null, photo: null, ray: null, must: false, prescribed: true }], clinics: [], items: [{ ...medicine, title: '', months: null, clinicId: null, medicineId: 'medicine-1' }, { ...payment, title: '', payeeId: 'payee-1', skipped: false }] };
  const raw = JSON.stringify(version1());
  const values_ = new Map([[DATA_KEY, raw]]);
  const store = createStore({
    getItem: (key) => values_.get(key) ?? null, setItem: (key, value) => values_.set(key, value), removeItem: (key) => values_.delete(key),
  });
  assert.deepEqual(store.load().data, expected);
  assert.equal(values_.get(DATA_KEY), raw, '읽기만 해서는 바꾸지 않는다');
  assert.equal(store.save({ ...expected, items: [expected.items[1]] }).ok, true);
  assert.equal(values_.get(BACKUP_KEY), raw);
  values_.set(DATA_KEY, '깨짐');
  assert.deepEqual(store.restoreBackup().data, expected);
  assert.deepEqual(parseBackup(raw).data, expected);
  assert.equal(validateData(expected), null);
});

test('예전 형식이라도 잘못된 데이터는 거부한다', () => {
  const bad = version1();
  bad.items[0].days = 59;
  assert.equal(parseBackup(JSON.stringify(bad)).ok, false);
  for (const data of [null, [], { schemaVersion: 1 }, { schemaVersion: 1, items: [null] }]) assert.ok(validateData(upgradeData(data)));
});

test('최근 등록은 같은 종류에서 겹치지 않게 최근 것부터 고른다', () => {
  const make = (medicineId, clinicId = null) => createItem({ type: 'medicine', medicineId, startDate: '2027-01-01', days: 1, clinicId });
  const items = [make('가'), make('나', '병원1'), make('가'), make('나', '병원2'), createItem({ type: 'visit', title: '방문', clinicId: 'c', dueDate: '2027-01-01' })];
  assert.deepEqual(recentItems(items, 'medicine'), [items[3], items[2], items[1]]);
  assert.equal(recentItems(items, 'medicine', 1).length, 1);
  assert.deepEqual(recentItems(items, 'payment'), []);
  const clinics = [{ id: '병원1', name: '첫째 의원' }, { id: '병원2', name: '둘째 의원' }];
  const data = { items, clinics, payees: [], medicines: [{ id: '가', name: '가짜 약 가' }, { id: '나', name: '가짜 약 나' }] };
  assert.deepEqual(filterItems(data, { state: 'active', type: 'all', query: '첫째' }, '2027-01-01'), [items[1]]);
  assert.deepEqual(filterItems(data, { state: 'active', type: 'all', query: '가짜 약 가' }, '2027-01-01').length, 2);
});
