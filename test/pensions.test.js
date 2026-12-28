import test from 'node:test';
import assert from 'node:assert/strict';
import { addPastDeposits, firstPastYear, pastDepositMonths, removePastDeposits } from '../js/rules/pastdeposits.js';
import { needsBackup, parseBackup } from '../js/rules/backup.js';
import { isBankHoliday, toBankDay } from '../js/rules/holidays.js';
import { emptyData, upgradeData, validateData } from '../js/rules/items.js';
import {
  boardDeposits, findDeposit, firstPayMonth, guaranteePeriod, isPayMonth, monthDeposits, nextPendingMonth, parseDepositForm, parsePensionForm, payDate, pensionCatalog, previousDeposit, remainingCount, removeDeposit,
  restoreDeposit, saveDeposit, undoSaveDeposit, yearDeposits, yearTotals,
} from '../js/rules/pensions.js';

const pension = (id, extra = {}) => ({
  id, name: `가짜 연금 ${id}`, kind: 'insurance', company: '가짜보험', phone: null, startDate: null, payDay: 25, holidayRule: 'after', startMonth: '2027-01', cycle: 1,
  endMonth: null, guaranteeYears: null, coverage: '', amount: 1000, bank: '예시은행', memo: '', sensitive: false, ...extra,
});
const got = (id, month, amount, extra = {}) => ({
  id: `${id}-${month}`, pensionId: id, month, dueDate: `${month}-25`, receivedDate: `${month}-25`, amount, bank: null, memo: '', skipped: false, ...extra,
});
const dataWith = (pensions, deposits = []) => {
  const data = { ...emptyData(), pensions, deposits };
  assert.equal(validateData(data), null);
  return data;
};
const values = (extra = {}) => ({
  kind: 'insurance', name: '가짜 연금', company: '', phone: '', startDate: '2021-03-18', payDay: '25', holidayRule: 'after', cycle: '1', amount: '1,000',
  bank: '', period: 'life', endMonth: '', guaranteeYears: '', coverage: '', memo: '', sensitive: false, ...extra,
});
const received = (extra = {}) => ({ receivedDate: '2027-01-25', amount: 1000, bank: null, memo: '', skipped: false, ...extra });

const closedDays = (year) => {
  const days = [];
  for (let time = Date.UTC(year, 0, 1); new Date(time).getUTCFullYear() === year; time += 86400000) {
    const day = new Date(time).getUTCDay();
    const date = [year, new Date(time).getUTCMonth() + 1, new Date(time).getUTCDate()].map((part) => String(part).padStart(2, '0')).join('-');
    if (day !== 0 && day !== 6 && isBankHoliday(date)) days.push(date.slice(5));
  }
  return days;
};

test('평일에 쉬는 날을 공휴일과 대체공휴일까지 구한다', () => {
  assert.deepEqual(closedDays(2027), ['01-01', '02-08', '02-09', '03-01', '05-03', '05-05', '05-13', '07-19', '08-16', '09-14', '09-15', '09-16', '10-04', '10-11', '12-27']);
  // 어린이날과 부처님오신날이 겹치고, 추석 연휴가 일요일과 겹친 해. 제헌절은 아직 공휴일이 아니다.
  assert.deepEqual(closedDays(2025), ['01-01', '01-28', '01-29', '01-30', '03-03', '05-01', '05-05', '05-06', '06-06', '08-15', '10-03', '10-06', '10-07', '10-08', '10-09', '12-25']);
  // 추석과 개천절이 겹치면 하루만 더 쉰다.
  assert.deepEqual(closedDays(2028).filter((day) => day.startsWith('10')), ['10-02', '10-03', '10-04', '10-05', '10-09']);
  assert.equal(isBankHoliday('2027-06-06'), true);
  assert.equal(isBankHoliday('2027-06-07'), false, '현충일은 대체공휴일이 없다');
});

test('쉬는 날을 앞뒤로 피한 입금 예정일을 구한다', () => {
  assert.equal(toBankDay('2027-02-07', -1), '2027-02-05');
  assert.equal(toBankDay('2027-02-07', 1), '2027-02-10');
  const on = (holidayRule, payDay, month) => payDate(pension('a', { holidayRule, payDay }), month);
  assert.deepEqual(on('after', 25, '2027-04'), { base: '2027-04-25', date: '2027-04-26' });
  assert.deepEqual(on('before', 25, '2027-04'), { base: '2027-04-25', date: '2027-04-23' });
  assert.deepEqual(on('same', 25, '2027-04'), { base: '2027-04-25', date: '2027-04-25' });
  assert.equal(on('same', 31, '2027-02').date, '2027-02-28');
  assert.equal(on('same', 30, '2028-02').date, '2028-02-29');
  assert.equal(on('after', 31, '2027-10').date, '2027-11-01', '달을 넘겨도 된다');
});

test('다음에 받을 달과 남은 횟수는 주기와 받는 기간을 따른다', () => {
  const quarterly = pension('a', { cycle: 3, startMonth: '2027-02', endMonth: '2027-12' });
  const data = dataWith([quarterly], [got('a', '2027-02', 1)]);
  assert.equal(nextPendingMonth(data, quarterly), '2027-05');
  assert.equal(remainingCount(data, quarterly), 3);
  assert.equal(remainingCount(data, pension('a')), null);
  const all = dataWith([quarterly], ['02', '05', '08', '11'].map((month) => got('a', `2027-${month}`, 1)));
  assert.equal(nextPendingMonth(all, quarterly), null);
  assert.deepEqual(boardDeposits(all, '2028-01-01'), { check: [], planned: [] });
});

test('입금을 확인하면 기록하고 다음 달로 넘어가며 되돌릴 수 있다', () => {
  const data = dataWith([pension('a')]);
  const copy = structuredClone(data);
  const saved = saveDeposit(data, 'a', '2027-01', received({ amount: 1200 }), true, 'd');
  assert.deepEqual(data, copy, '받은 데이터를 바꾸지 않는다');
  assert.equal(validateData(saved.data), null);
  assert.deepEqual(saved.data.deposits, [{ id: 'd', pensionId: 'a', month: '2027-01', dueDate: '2027-01-25', ...received({ amount: 1200 }) }]);
  assert.equal(saved.data.pensions[0].amount, 1200);
  assert.equal(nextPendingMonth(saved.data, saved.data.pensions[0]), '2027-02');
  assert.deepEqual(undoSaveDeposit(saved.data, saved).data, data);

  // 같은 달을 다시 저장하면 고치고, 두 건이 되지 않는다.
  const fixed = saveDeposit(saved.data, 'a', '2027-01', received({ amount: 1300 }));
  assert.equal(fixed.data.deposits.length, 1);
  assert.equal(fixed.data.deposits[0].id, 'd');
  assert.equal(fixed.data.pensions[0].amount, 1200, '고르지 않으면 예상 금액은 그대로다');
  assert.deepEqual(undoSaveDeposit(fixed.data, fixed).data, saved.data);
  assert.equal(undoSaveDeposit(fixed.data, saved).error.code, 'changed');
  assert.equal(saveDeposit(data, 'none', '2027-01', received()).error.code, 'not-found');
});

test('입금 확인을 취소하면 다시 확인할 입금이 되고, 지금 주기에 없는 달이면 알린다', () => {
  const data = dataWith([pension('a')], [got('a', '2027-01', 1000)]);
  const removed = removeDeposit(data, 'a-2027-01');
  assert.equal(removed.returns, true);
  assert.equal(nextPendingMonth(removed.data, removed.data.pensions[0]), '2027-01');
  assert.deepEqual(restoreDeposit(removed.data, removed.removed).data, data);
  assert.equal(restoreDeposit(data, removed.removed).error.code, 'changed');
  const changed = dataWith([pension('a', { cycle: 3, startMonth: '2027-02' })], [got('a', '2027-01', 1000), got('a', '2027-03', 1000)]);
  assert.equal(removeDeposit(changed, 'a-2027-01').returns, false);
  assert.equal(removeDeposit(changed, 'a-2027-03').returns, false);
  assert.equal(removeDeposit(changed, 'none').error.code, 'not-found');
});

test('한 달의 받은 금액과 예정 금액을 나누고 다 들어왔을 때만 지난달과 견준다', () => {
  const data = dataWith([pension('a'), pension('b', { payDay: 10, amount: 500 })], [
    got('a', '2027-01', 1000), got('b', '2027-01', 500), got('b', '2027-02', 700, { dueDate: '2027-02-10' }),
  ]);
  const open = monthDeposits(data, '2027-02', '2027-02-20');
  assert.deepEqual([open.paid, open.left, open.count, open.change.state], [700, 1000, 2, 'open']);
  assert.deepEqual(open.entries.map(({ state }) => state), ['done', 'planned']);
  const full = dataWith(data.pensions, [...data.deposits, got('a', '2027-02', 1000)]);
  assert.deepEqual(monthDeposits(full, '2027-02', '2027-02-26').change, { state: 'more', change: 200 });
  assert.equal(monthDeposits(full, '2027-01', '2027-02-26').change.state, 'none');
  // 금액을 적지 않은 것이 있거나 건너뛴 것
  const missing = dataWith(data.pensions, [...data.deposits, got('a', '2027-02', null)]);
  assert.deepEqual([monthDeposits(missing, '2027-02', '2027-02-26').missing, monthDeposits(missing, '2027-02', '2027-02-26').change.state], [1, 'missing']);
  const skipped = dataWith(data.pensions, [...data.deposits, got('a', '2027-02', null, { receivedDate: null, skipped: true })]);
  assert.deepEqual(monthDeposits(skipped, '2027-02', '2027-02-26').change, { state: 'less', change: 800 });
  // 이번 달을 볼 때만 앞선 달의 확인하지 않은 입금을 알린다.
  assert.deepEqual(monthDeposits(data, '2027-04', '2027-04-01').earlier.map(({ month, pension: { id } }) => `${id}${month}`), ['a2027-02', 'b2027-03', 'a2027-03']);
  assert.deepEqual(monthDeposits(data, '2027-05', '2027-04-01').earlier, []);
});

test('한 해의 합계와 지난해와의 차이는 다 들어온 달까지만 센다', () => {
  const months = (year, last, amount) => Array.from({ length: last }, (_, index) => got('a', `${year}-${String(index + 1).padStart(2, '0')}`, amount));
  const data = dataWith([pension('a', { startMonth: '2026-01' })], [...months(2026, 12, 1000), ...months(2027, 2, 1100)]);
  const { paid, left, rows, months: monthly } = yearDeposits(data, '2027', '2027-03-01');
  assert.deepEqual([paid, left, rows.length, monthly[0].paid, monthly[2].left], [2200, 10000, 1, 1100, 1000]);
  assert.deepEqual(yearTotals(data, '2027-03-01').map((entry) => entry.rows.map((row) => [row.pension.id, row.series, row.paid])), [[['a', 0, 2200]], [['a', 0, 12000]]]);
  assert.deepEqual(yearTotals(data, '2027-03-01').map(({ rows: _, ...entry }) => entry), [
    { year: '2027', before: '2026', until: 2, paid: 2200, paidMonths: 2, average: 1100, state: 'more', change: 200 },
    { year: '2026', before: '2025', until: 12, paid: 12000, paidMonths: 12, average: 1000, state: 'none', change: 0 },
  ]);
});

test('연금마다의 합계와 색은 등록한 순서를 따르고, 앞 달과 견준다', () => {
  const data = dataWith([pension('a'), pension('b', { startMonth: '2027-02' }), pension('c')], [
    got('a', '2027-01', 1000), got('a', '2027-02', 900), got('b', '2027-02', 5000), got('c', '2027-01', 700),
  ]);
  const { rows } = monthDeposits(data, '2027-02', '2027-02-20');
  assert.deepEqual(rows.map((row) => [row.pension.id, row.series, row.paid, row.left, row.change]), [
    ['b', 1, 5000, 0, { state: 'none', change: 0 }], ['a', 0, 900, 0, { state: 'less', change: 100 }], ['c', 2, 0, 1000, { state: 'open', change: 0 }],
  ]);
  const { parts, months, rows: yearRows } = yearDeposits(data, '2027', '2027-02-20');
  assert.deepEqual(parts.map((part) => [part.pension.id, part.series, part.others]), [['a', 0, 0], ['b', 1, 0], ['c', 2, 0]]);
  assert.deepEqual(months[1].parts.map(({ paid, left }) => [paid, left]), [[900, 0], [5000, 0], [0, 1000]]);
  assert.deepEqual(yearRows.map((row) => [row.pension.id, row.series]), [['b', 1], ['a', 0], ['c', 2]]);
});

test('앞의 연금이 끝나도 색은 그대로이고, 다섯째부터는 하나로 모은다', () => {
  const many = ['a', 'b', 'c', 'd', 'e', 'f'].map((id) => pension(id));
  many[0].endMonth = '2027-12';
  const partsIn = (list) => yearDeposits(dataWith(list), '2028', '2027-01-01').parts.map((part) => [part.pension.id, part.series, part.others]);
  assert.deepEqual(partsIn(many), [['b', 1, 0], ['c', 2, 0], ['d', 3, 0], ['e', 4, 2]]);
  assert.deepEqual(partsIn(many.slice(0, 5)).at(-1), ['e', 4, 0]);
  const { months } = yearDeposits(dataWith(many), '2027', '2027-01-01');
  assert.deepEqual([months[0].parts.length, months[0].parts[4].left], [5, 2000]);
});

test('현황판에는 연금마다 확인할 가장 이른 입금과 다음 입금 하나씩만 보인다', () => {
  const data = dataWith([pension('a'), pension('b', { startMonth: '2027-05' })]);
  const { check, planned } = boardDeposits(data, '2027-03-25');
  assert.deepEqual(check.map(({ month, state, more }) => [month, state, more]), [['2027-01', 'check', 2]]);
  assert.deepEqual(planned.map(({ month }) => month), ['2027-04', '2027-05']);
  assert.equal(findDeposit(data, 'a', '2027-03', '2027-03-25').state, 'today');
  assert.equal(findDeposit(data, 'none', '2027-03', '2027-03-25'), null);
  assert.equal(needsBackup([...data.items, ...data.pensions], null, '2027-03-25'), true);
});

test('지난번 입금은 그 달보다 앞서 금액을 적은 것이다', () => {
  const data = dataWith([pension('a')], [got('a', '2027-03', 3), got('a', '2027-01', 1), got('a', '2027-02', null)]);
  assert.equal(previousDeposit(data, 'a', '2027-03').month, '2027-01');
  assert.equal(previousDeposit(data, 'a', '2027-01'), null);
});

test('개시일과 지급일로 처음 받는 달과 받는 달을 구한다', () => {
  const on = (startDate, payDay) => firstPayMonth({ startDate, payDay });
  assert.equal(on('2021-03-18', 18), '2021-03');
  assert.equal(on('2021-03-18', 17), '2021-04', '지급일이 개시일보다 빠르면 다음 달부터 받는다');
  assert.equal(on('2021-02-28', 31), '2021-02', '말일은 그 달의 마지막 날이다');
  assert.equal(on('2021-12-31', 1), '2022-01');
  assert.equal(on(null, 18), null);
  const quarterly = pension('a', { startDate: '2021-02-10', payDay: 10, cycle: 3, startMonth: '2027-02', endMonth: '2027-08' });
  assert.deepEqual(['2020-11', '2021-02', '2021-03', '2026-11', '2027-08', '2027-11'].map((month) => isPayMonth(quarterly, month)), [false, true, false, true, true, false]);
});

test('보증 기간은 개시일부터 세어 마지막 날과 남은 달수를 구한다', () => {
  const on = (startDate, guaranteeYears, today) => guaranteePeriod({ startDate, guaranteeYears }, today);
  assert.deepEqual(on('2021-03-18', 10, '2026-12-28'), { end: '2031-03-17', months: 50 });
  assert.equal(on('2021-03-18', 10, '2026-12-18').months, 51);
  assert.equal(on('2021-03-18', 10, '2031-03-17').months, 0);
  assert.equal(on('2021-03-18', 10, '2031-03-18').months, null);
  assert.equal(on('2021-01-01', 1, '2021-01-01').end, '2021-12-31');
  assert.equal(on(null, 10, '2027-01-01'), null);
  assert.equal(on('2021-03-18', null, '2027-01-01'), null);
});

test('연금 입력을 검사하고, 처음에는 이번 달부터 챙긴다', () => {
  const today = '2027-02-10';
  assert.deepEqual(Object.keys(parsePensionForm(values({ kind: '', name: ' ', startDate: '', payDay: '', amount: '가', phone: '가', guaranteeYears: '0', period: 'fixed' }), today).errors).sort(),
    ['amount', 'endMonth', 'guaranteeYears', 'kind', 'name', 'payDay', 'phone', 'startDate']);
  assert.match(parsePensionForm(values({ period: 'fixed', endMonth: '2021-02' }), today).errors.endMonth, /빠릅니다/);
  assert.equal(parsePensionForm(values({ guaranteeYears: '10년' }), today).ok, false);
  const { fields } = parsePensionForm(values({ phone: '0200000000', period: 'life', endMonth: '2030-01', guaranteeYears: ' 10 ' }), today);
  assert.deepEqual([fields.phone, fields.endMonth, fields.amount, fields.payDay, fields.guaranteeYears, fields.startMonth], ['02-0000-0000', null, 1000, 25, 10, '2027-02']);
  assert.equal(validateData(pensionCatalog.add(emptyData(), fields, 'p').data), null);
  const startOf = (extra) => parsePensionForm(values(extra), today).fields.startMonth;
  assert.equal(startOf({ startDate: '2027-06-25' }), '2027-06', '아직 개시하지 않았으면 처음 받는 달부터다');
  assert.equal(startOf({ cycle: '3' }), '2027-03', '3월부터 석 달마다');
  assert.equal(startOf({ startDate: '2021-04-25', cycle: '12' }), '2027-04');
});

test('연금을 고쳐도 지난 달이 확인할 입금으로 쏟아지지 않는다', () => {
  const today = '2027-04-10';
  const startOf = (previous, extra) => parsePensionForm(values(extra), today, previous, '2027-04').fields.startMonth;
  assert.equal(startOf(pension('a'), {}), '2027-01', '개시일을 나중에 적어도 그대로다');
  assert.equal(startOf(pension('a'), { startDate: '' }), '2027-01');
  assert.equal(startOf(pension('a', { cycle: 3 }), {}), '2027-04', '자주 받게 바꾸면 다음에 받을 달부터 센다');
  assert.equal(startOf(pension('a'), { cycle: '3' }), '2027-06');
  assert.equal(startOf(pension('a'), { startDate: '2027-07-25' }), '2027-07');
  assert.match(parsePensionForm(values({ startDate: '' }), today, pension('a', { startDate: '2021-03-18' })).errors.startDate, /골라/);
  assert.match(parsePensionForm(values({ startDate: '', guaranteeYears: '10' }), today, pension('a')).errors.startDate, /보증 기간/);
});

test('지난 입금은 처음 받은 달부터 예정일이 지난 달까지 한꺼번에 넣고 되돌린다', () => {
  const data = dataWith([pension('a', { startDate: '2025-03-25', holidayRule: 'before' })], [got('a', '2027-01', 1000)]);
  assert.equal(firstPastYear(data.pensions[0]), '2025');
  assert.equal(firstPastYear(pension('b')), null);
  const monthsOf = (year, today = '2027-02-20') => pastDepositMonths(data, 'a', year, today).map(({ month, day, record }) => [month.slice(5), day, record !== null]);
  assert.deepEqual(monthsOf('2025').slice(0, 2), [['03', '25', false], ['04', '25', false]]);
  assert.deepEqual(monthsOf('2027'), [['01', '25', true]], '2월분은 아직 예정일 전이다');
  assert.deepEqual(monthsOf('2027', '2027-02-25')[1], ['02', '25', false]);
  assert.deepEqual(pastDepositMonths(data, 'none', '2027', '2027-02-25'), []);
  // 쉬는 날을 피한 날이 다른 달이면 기본 지급일을 채운다.
  const late = dataWith([pension('a', { payDay: 31, holidayRule: 'after' })]);
  assert.equal(pastDepositMonths(late, 'a', '2027', '2027-12-01').find(({ month }) => month === '2027-10').day, '31');

  const copy = structuredClone(data);
  let count = 0;
  const added = addPastDeposits(data, 'a', [{ dueDate: '2026-04-24', amount: 900 }, { dueDate: '2026-05-20', amount: 950 }], () => `n${count += 1}`);
  assert.deepEqual(data, copy);
  assert.equal(validateData(added.data), null);
  assert.deepEqual(added.added[0], { id: 'n1', pensionId: 'a', month: '2026-04', dueDate: '2026-04-24', receivedDate: '2026-04-24', amount: 900, bank: null, memo: '', skipped: false });
  assert.deepEqual([added.added[1].dueDate, added.added[1].receivedDate], ['2026-05-22', '2026-05-20'], '예정일은 부처님오신날 연휴 앞의 금요일이다');
  assert.equal(nextPendingMonth(added.data, added.data.pensions[0]), '2027-02');
  assert.equal(added.data.pensions[0].amount, 1000, '예상 금액은 바꾸지 않는다');
  assert.deepEqual(removePastDeposits(added.data, added.added), { ok: true, data, kept: 0 });
  const fixed = saveDeposit(added.data, 'a', '2026-04', received({ amount: 1 })).data;
  assert.equal(removePastDeposits(fixed, added.added).kept, 1);
  assert.equal(addPastDeposits(data, 'a', [{ dueDate: '2027-01-02', amount: 1 }]).error.code, 'duplicate-month');
  assert.equal(addPastDeposits(data, 'none', []).error.code, 'not-found');
});

test('입금 확인의 입력을 검사한다', () => {
  const form = (extra) => parseDepositForm({ receivedDate: '2027-01-25', amount: '1,000', bank: ' ', memo: '', ...extra }, '2027-01-25');
  assert.deepEqual(form({}).fields, received());
  assert.match(form({ receivedDate: '2027-01-26' }).errors.receivedDate, /오늘이나 지난/);
  assert.match(form({ receivedDate: '' }).errors.receivedDate, /들어온 날/);
  assert.match(form({ amount: '-1' }).errors.amount, /숫자/);
});

test('입금 기록이 있는 연금은 지우지 않는다', () => {
  const data = dataWith([pension('a'), pension('b')], [got('a', '2027-01', 1)]);
  assert.match(pensionCatalog.remove(data, 'a').error.message, /입금 기록 1건/);
  const removed = pensionCatalog.remove(data, 'b');
  assert.deepEqual(pensionCatalog.restore(removed.data, removed).data, data);
});

test('버전 12 데이터에 빈 연금 목록을 더하고 나머지는 그대로 둔다', () => {
  const { pensions, deposits, ...rest } = emptyData();
  const before = { ...rest, schemaVersion: 12 };
  const data = upgradeData(before);
  assert.deepEqual(data, { ...before, schemaVersion: 15, pensions: [], deposits: [] });
  assert.deepEqual(parseBackup(JSON.stringify(before)).data, data);
});

test('버전 13 연금에 개시일과 보증 기간의 연수를 더하고, 적어 둔 보증 기간은 메모로 옮긴다', () => {
  const old = (id, extra) => {
    const { startDate, guaranteeYears, coverage, ...rest } = pension(id);
    return { ...rest, guaranteeMonth: null, ...extra };
  };
  const before = { ...emptyData(), schemaVersion: 13, pensions: [old('a', {}), old('b', { guaranteeMonth: '2031-03', memo: '가짜 메모' })], deposits: [got('a', '2027-01', 1)] };
  const data = parseBackup(JSON.stringify(before)).data;
  assert.deepEqual(data, { ...before, schemaVersion: 15, pensions: [pension('a'), pension('b', { memo: '가짜 메모\n보증 기간: 2031년 3월까지' })] });
  assert.equal(validateData(data), null);
});

test('버전 14 연금에 빈 보장 내용을 더하고, 적은 글은 그대로 저장한다', () => {
  const { coverage, ...old } = pension('a');
  const before = { ...emptyData(), schemaVersion: 14, pensions: [old], deposits: [got('a', '2027-01', 1)] };
  assert.deepEqual(parseBackup(JSON.stringify(before)).data, { ...before, schemaVersion: 15, pensions: [pension('a')] });
  assert.equal(parseBackup(JSON.stringify({ ...before, pensions: ['x'] })).ok, false);
  const text = '가짜 보장 <b>1</b>\n둘째 줄';
  assert.equal(parsePensionForm(values({ coverage: text }), '2027-02-10').fields.coverage, text);
});

test('잘못된 연금과 입금 기록을 거부한다', () => {
  const wrong = (change) => {
    const data = structuredClone(dataWith([pension('a')], [got('a', '2027-01', 1)]));
    change(data);
    return validateData(data);
  };
  for (const patch of [{ payDay: 0 }, { payDay: 32 }, { cycle: 2 }, { holidayRule: '' }, { startMonth: '2027-1' }, { endMonth: '' }, { amount: -1 }, { kind: 'x' }, { startDate: '' }, { startDate: '2027-02-30' }, { guaranteeYears: 0 }, { guaranteeYears: '10' }, { bank: '' }, { coverage: null }, { extra: 1 }]) {
    assert.ok(wrong(({ pensions }) => Object.assign(pensions[0], patch)), JSON.stringify(patch));
  }
  for (const patch of [{ receivedDate: null }, { skipped: true }, { month: '2027-00' }, { pensionId: 'none' }, { amount: 1.5 }]) {
    assert.ok(wrong(({ deposits }) => Object.assign(deposits[0], patch)), JSON.stringify(patch));
  }
  assert.match(wrong(({ deposits }) => deposits.push({ ...deposits[0], id: 'other' })), /같은 달/);
});
