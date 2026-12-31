import test from 'node:test';
import assert from 'node:assert/strict';
import { parseBackup } from '../js/rules/backup.js';
import { createItem, emptyData, validateData } from '../js/rules/items.js';
import { payKindCatalog } from '../js/rules/payees.js';
import {
  addReading, compareMeterMonths, compareMeterYears, hasHiddenPayment, meterMonths, meterUsage, meterYears, parseReading, readMeterValue, removeReading, restoreReadings, updateReading,
} from '../js/rules/meters.js';

const TODAY = '2026-12-27';
const make = (rows) => rows.reduce((data, [id, date, value, isStart = false, kindId = 'gas']) => addReading(data, kindId, { date, value, isStart }, id).data, emptyData());
const used = (data) => meterUsage(data, 'gas').map((entry) => [entry.reading.id, entry.used]);
const parse = (data, values, extra = {}) => parseReading({ value: '100', date: TODAY, isStart: false, ...values }, { data, kindId: 'gas', today: TODAY, describe: ({ value }) => String(value), ...extra });
const payment = (id, dueDate, amount, extra = {}) => ({
  ...createItem({ type: 'payment', payeeId: 'p', dueDate, amount, memo: '', sensitive: false, repeat: null }, id), completedAt: dueDate, ...extra,
});
const withPayments = (data, items) => ({ ...data, items,
  payees: [{ id: 'p', name: '예시 가스', kindId: 'gas', organization: null, method: null, varies: true, endDate: null, aliases: [], memo: '', sensitive: false }] });

test('쓴 양은 앞의 지침과의 차이이고, 적은 차례가 아니라 날짜의 차례로 센다', () => {
  const data = make([['b', '2026-11-27', 4752], ['a', '2026-10-27', 4705], ['c', '2026-12-27', 4821.5], ['w', '2026-11-01', 10, false, 'water']]);
  assert.equal(validateData(data), null);
  assert.deepEqual(used(data), [['a', null], ['b', 47], ['c', 69.5]]);
  assert.deepEqual(meterUsage(make([['a', '2026-10-27', 0.1], ['b', '2026-11-27', 0.3]]), 'gas')[1].used, 0.2);
});

test('계량기를 바꾸면 새로 세고, 같은 날의 헌 계량기 숫자까지는 센다', () => {
  const data = make([['a', '2026-10-27', 4705], ['new', '2026-11-10', 3, true], ['old', '2026-11-10', 4725], ['c', '2026-11-27', 30]]);
  assert.deepEqual(used(data), [['a', null], ['old', 20], ['new', null], ['c', 27]]);
  const [month] = meterMonths(data, 'gas', '2026', TODAY).slice(10);
  assert.deepEqual([month.used, month.from, month.to, month.last.id], [47, '2026-10-27', '2026-11-27', 'c']);
  // 바꾼 지침을 지우면 다음 것이 새 계량기의 처음이 된다.
  assert.deepEqual(used(removeReading(data, 'new').data), [['a', null], ['old', 20], ['c', null]]);
  assert.deepEqual(used(removeReading(data, 'old').data), [['a', null], ['new', null], ['c', 27]]);
});

test('지침의 입력을 검사한다', () => {
  const data = make([['a', '2026-10-27', 4705], ['b', '2026-11-27', 4752]]);
  assert.deepEqual(['4,821', ' 48 21 ', '12.5', '0'].map(readMeterValue), [4821, 4821, 12.5, 0]);
  assert.deepEqual(['', '-1', '12.345', '사천', '12345678'].map(readMeterValue), [null, null, null, null, null]);
  assert.deepEqual(parse(data, { value: '4,821' }).fields, { date: TODAY, value: 4821, isStart: false });
  for (const [values, name] of [[{ value: '' }, 'value'], [{ value: '많음' }, 'value'], [{ date: '' }, 'date'], [{ date: '2026-12-28' }, 'date'], [{ value: '4760', date: '2026-11-27' }, 'date']]) {
    assert.deepEqual(Object.keys(parse(data, values).errors), [name], JSON.stringify(values));
  }
  // 작으면 계량기를 바꿨는지 묻고, 바꿨다고 하면 받는다.
  assert.equal(parse(data, { value: '12' }).isSmaller, true);
  assert.equal(parse(data, { value: '12', isStart: true }).ok, true);
  // 사이에 적을 때는 뒤의 지침보다 클 수 없다.
  assert.ok(parse(data, { value: '4760', date: '2026-11-01' }).errors.value.includes('4752보다 큽니다'));
  assert.equal(parse(data, { value: '4720', date: '2026-11-01' }).ok, true);
  assert.equal(parse(data, { value: '4752', date: '2026-11-27' }, { exceptId: 'b' }).ok, true);
});

test('고치고 되돌린다. 그 사이에 바뀌었으면 되돌리지 않는다', () => {
  const data = make([['a', '2026-10-27', 4705]]);
  const changed = updateReading(data, 'a', { value: 4700 }).data;
  assert.equal(changed.meterReadings[0].value, 4700);
  assert.deepEqual(restoreReadings(changed, data.meterReadings, changed.meterReadings).data, data);
  assert.equal(restoreReadings(data, [], changed.meterReadings).error.code, 'changed');
  for (const result of [updateReading(data, 'x', {}), removeReading(data, 'x')]) assert.equal(result.error.code, 'not-found');
});

test('달마다와 해마다의 가스비와 쓴 양', () => {
  const items = [payment('1', '2025-12-10', 50000), payment('2', '2026-11-10', 30000), payment('3', '2026-12-31', 40000, { completedAt: null }), payment('4', '2026-10-10', null), payment('5', '2026-09-10', 9, { skipped: true })];
  const data = withPayments(make([['a', '2025-11-27', 4000], ['b', '2025-12-27', 4100], ['c', '2026-01-27', 4180], ['d', '2026-12-05', 4500]]), items);
  assert.equal(validateData(data), null);
  const months = meterMonths(data, 'gas', '2026', TODAY);
  assert.deepEqual([months.length, months[0].key, months[11].key], [12, '2026-01', '2026-12']);
  assert.deepEqual(months.filter(({ count, last }) => count > 0 || last).map(({ key, paid, left, missing, used: amount }) => [key, paid, left, missing, amount]),
    [['2026-01', 0, 0, 0, 80], ['2026-10', 0, 0, 1, null], ['2026-11', 30000, 0, 0, null], ['2026-12', 0, 40000, 0, 320]]);
  assert.deepEqual(meterYears(data, 'gas', TODAY).map(({ key, paid, left, used: amount }) => [key, paid, left, amount]), [['2025', 50000, 0, 100], ['2026', 30000, 40000, 400]]);
  assert.equal(hasHiddenPayment(data, 'gas'), false);
  assert.equal(hasHiddenPayment({ ...data, items: [{ ...items[0], sensitive: true }] }, 'gas'), true);
  assert.deepEqual(meterYears(emptyData(), 'gas', TODAY), []);
});

test('저장 형식 22를 읽고, 잘못된 지침은 거부한다', () => {
  const { meterReadings, ...before } = emptyData();
  assert.deepEqual(parseBackup(JSON.stringify({ ...before, schemaVersion: 22 })).data, emptyData());
  const data = make([['a', '2026-10-27', 4705]]);
  const [reading] = data.meterReadings;
  for (const patch of [{ value: -1 }, { value: '1' }, { date: '2026-02-30' }, { kindId: 'mobile' }, { isStart: 1 }, { extra: 1 }, { id: '' }]) {
    assert.equal(typeof validateData({ ...data, meterReadings: [{ ...reading, ...patch }] }), 'string', JSON.stringify(patch));
  }
  assert.equal(typeof validateData({ ...data, payKinds: [] }), 'string');
});

test('지침을 적어 둔 납부 종류는 지우지 않는다', () => {
  assert.equal(payKindCatalog.remove(make([['a', '2026-10-27', 4705]]), 'gas').error.code, 'in-use');
  assert.equal(payKindCatalog.remove(emptyData(), 'gas').ok, true);
});

test('달마다 고른 해와 전년의 같은 달을 견준다. 한쪽을 모르면 증감이 없다', () => {
  const items = [payment('1', '2025-12-10', 50000), payment('2', '2026-12-10', 42000), payment('3', '2025-11-10', 30000), payment('4', '2026-11-10', null), payment('5', '2026-10-10', 9000)];
  const data = withPayments(make([['a', '2025-11-27', 100], ['b', '2025-12-27', 177.5], ['c', '2026-11-27', 500], ['d', '2026-12-27', 569]]), items);
  const rows = compareMeterMonths(data, 'gas', '2026', TODAY);
  assert.deepEqual(rows[11], { key: '2026-12', money: { now: 42000, before: 50000, change: -8000 }, used: { now: 69, before: 77.5, change: -8.5 } });
  // 금액을 적지 않은 달과 전년에 없는 달은 견주지 않는다.
  assert.deepEqual([rows[10].money, rows[9].money], [{ now: null, before: 30000, change: null }, { now: 9000, before: null, change: null }]);
  assert.equal(compareMeterMonths(data, 'gas', '2025', TODAY)[11].money.change, null);
});

test('해마다는 두 해 모두 기록이 있는 달끼리만 견준다', () => {
  const months = (year, list) => list.map(([month, amount]) => payment(`${year}-${month}`, `${year}-${String(month).padStart(2, '0')}-10`, amount));
  const all = (amount) => Array.from({ length: 12 }, (_, index) => [index + 1, amount]);
  const compare = (items, today = TODAY) => compareMeterYears(withPayments(emptyData(), items), 'gas', today).map(({ key, money }) => [key, money]);
  assert.deepEqual(compare([...months(2025, all(100)), ...months(2026, all(90))]), [
    ['2025', { now: 1200, before: null, change: null, months: null }], ['2026', { now: 1080, before: 1200, change: -120, months: null }]]);
  // 석 달만 지난 해를 열두 달과 견주지 않는다.
  assert.deepEqual(compare([...months(2026, all(100)), ...months(2027, [[1, 110], [2, 120], [3, 90]])], '2027-03-20')[1], ['2027', { now: 320, before: 300, change: 20, months: [1, 2, 3] }]);
  // 전년을 중간부터 적었어도 같은 달끼리이다. 겹치는 달이 없으면 견주지 않는다.
  assert.deepEqual(compare([...months(2025, [[11, 50], [12, 70]]), ...months(2026, all(60))])[1][1], { now: 120, before: 120, change: 0, months: [11, 12] });
  assert.deepEqual(compare([...months(2025, [[1, 50]]), ...months(2026, [[2, 60]])])[1][1], { now: 60, before: null, change: null, months: null });
});
