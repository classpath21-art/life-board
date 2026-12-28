// 연금과 입금: 입금 예정일, 확인할 입금, 입금 확인과 취소, 달과 해의 합계.
// 저장하는 것은 연금 정보와 확인한 입금뿐이다. 아직 확인하지 않은 입금은 연금 정보로 그때그때 계산한다.

import { createCatalog, findEntry } from './catalog.js';
import { isPhone, formatPhone } from './clinics.js';
import { addDays, addMonths, endOfMonth, isValidDate } from './dates.js';
import { parseAmount } from './form.js';
import { toBankDay } from './holidays.js';
import { isGuaranteeYears, isMonth, newId } from './items.js';

export const pensionCatalog = createCatalog({
  list: 'pensions', ref: 'pensionId', label: '연금', users: 'deposits', describeUsage: (deposits) => `입금 기록 ${deposits.length}건`,
});

const failure = (code, message) => ({ ok: false, error: { code, message } });
const monthOf = (date) => date.slice(0, 7);
const nextMonth = (month, step) => {
  const date = addMonths(`${month}-01`, step);
  return date === null ? null : monthOf(date);
};
const monthNumber = (month) => Number(month.slice(0, 4)) * 12 + Number(month.slice(5));

/** 그 달의 기본 지급일(base)과 쉬는 날을 피한 입금 예정일(date). 그 달에 없는 날이면 말일이다. */
export function payDate(pension, month) {
  const last = endOfMonth(`${month}-01`);
  const day = `${month}-${String(pension.payDay).padStart(2, '0')}`;
  const base = day < last ? day : last;
  const step = { before: -1, after: 1, same: 0 }[pension.holidayRule];
  return { base, date: step === 0 ? base : toBankDay(base, step) };
}

const isEvery = (first, month, cycle) => (monthNumber(month) - monthNumber(first)) % cycle === 0;

/** 처음 받는 달: 개시일이거나 그 뒤인 첫 지급일이 있는 달. 개시일을 모르면 null. */
export function firstPayMonth({ startDate, payDay }) {
  if (startDate === null) return null;
  const month = monthOf(startDate);
  return payDate({ payDay, holidayRule: 'same' }, month).base >= startDate ? month : nextMonth(month, 1);
}

/** 연금을 받는 달인지. 챙기기 시작하기 전의 달도 주기에 맞으면 받는 달이다. */
export function isPayMonth(pension, month) {
  const first = firstPayMonth(pension);
  return (first === null || month >= first) && (pension.endMonth === null || month <= pension.endMonth) && isEvery(pension.startMonth, month, pension.cycle);
}

/** 보증 기간의 마지막 날과 남은 달수(끝났으면 null). 적지 않았으면 null. */
export function guaranteePeriod({ startDate, guaranteeYears }, today) {
  const after = startDate && guaranteeYears ? addMonths(startDate, guaranteeYears * 12) : null;
  if (after === null) return null;
  const end = addDays(after, -1);
  if (end < today) return { end, months: null };
  const months = monthNumber(monthOf(after)) - monthNumber(monthOf(today));
  return { end, months: addMonths(today, months) > after ? months - 1 : months };
}

function recordedMonths(data, pensionId) {
  return new Set(data.deposits.filter((deposit) => deposit.pensionId === pensionId).map(({ month }) => month));
}

// 아직 확인하지 않은 달을 이른 것부터 하나씩 낸다.
function* pendingMonths(data, pension) {
  const recorded = recordedMonths(data, pension.id);
  for (let month = pension.startMonth; month !== null && (pension.endMonth === null || month <= pension.endMonth); month = nextMonth(month, pension.cycle)) {
    if (!recorded.has(month)) yield month;
  }
}

/** 확인하지 않은 가장 이른 달. 다 받았으면 null. */
export function nextPendingMonth(data, pension) {
  return pendingMonths(data, pension).next().value ?? null;
}

/** 앞으로 받을 횟수. 평생 받으면 null. */
export function remainingCount(data, pension) {
  return pension.endMonth === null ? null : [...pendingMonths(data, pension)].length;
}

function pendingEntry(pension, month, today) {
  const { base, date } = payDate(pension, month);
  let state = 'planned';
  if (date <= today) state = date === today ? 'today' : 'check';
  return { pension, record: null, month, base, date, state, amount: pension.amount };
}

function recordEntry(pension, record) {
  return { pension, record, month: record.month, base: null, date: record.dueDate, state: record.skipped ? 'skipped' : 'done', amount: record.amount };
}

const byDate = (a, b) => (a.date < b.date ? -1 : Number(a.date > b.date)) || a.pension.name.localeCompare(b.pension.name, 'ko');

// 건너뛴 것은 받은 돈도 받을 돈도 아니다.
function sum(entries) {
  const total = { paid: 0, left: 0, count: 0, missing: 0 };
  for (const { state, amount } of entries) {
    if (state === 'skipped') continue;
    total.count += 1;
    if (amount === null) total.missing += 1;
    total[state === 'done' ? 'paid' : 'left'] += amount ?? 0;
  }
  return total;
}

function entriesBetween(data, from, to, today) {
  return data.pensions.flatMap((pension) => {
    const entries = data.deposits.filter((deposit) => deposit.pensionId === pension.id && deposit.month >= from && deposit.month <= to)
      .map((deposit) => recordEntry(pension, deposit));
    for (const month of pendingMonths(data, pension)) {
      if (month > to) break;
      if (month >= from) entries.push(pendingEntry(pension, month, today));
    }
    return entries;
  }).sort(byDate);
}

/** 앞의 것과 견준다. 다 들어오지 않았거나 금액이 빠졌으면 견주지 않는다. state는 none, open, missing, same, more, less. */
function compare(now, before) {
  let state = null;
  if (now.count === 0 || now.left > 0 || now.isOpen) state = 'open';
  else if (before.count === 0) state = 'none';
  else if (now.missing > 0 || before.missing > 0 || before.left > 0) state = 'missing';
  if (state) return { state, change: 0 };
  const change = now.paid - before.paid;
  if (change === 0) return { state: 'same', change };
  return { state: change > 0 ? 'more' : 'less', change: Math.abs(change) };
}

const SERIES_LIMIT = 4; // 색을 따로 주는 수. 더 많으면 색을 구별하기 어렵다.

/**
 * 받는 연금마다의 합계. 등록한 순서이고 series는 색의 차례다. 달과 해가 바뀌어도 같은 연금은 같은 색이다.
 * 다섯째부터는 같은 색을 쓴다.
 */
function sumByPension(data, entries) {
  return data.pensions.map((pension, index) => ({ pension, series: Math.min(index, SERIES_LIMIT), ...sum(entries.filter((entry) => entry.pension === pension)) }))
    .filter(({ count }) => count > 0);
}

const byPaid = (a, b) => b.paid - a.paid || b.left - a.left;

/** 한 달의 입금. 달은 실제로 받은 날이 아니라 기본 지급일이 있는 달이다. rows는 연금마다의 합계와 앞 달과의 차이(많은 것부터), earlier는 앞선 달의 확인하지 않은 입금. */
export function monthDeposits(data, month, today) {
  const entries = entriesBetween(data, month, month, today);
  const before = nextMonth(month, -1);
  const total = sum(entries);
  const isOpen = (list) => list.some(({ state }) => state !== 'done' && state !== 'skipped');
  const old = before === null ? [] : entriesBetween(data, before, before, today);
  const only = (list, pension) => list.filter((entry) => entry.pension === pension);
  return {
    entries, ...total, before,
    rows: sumByPension(data, entries).map((row) => ({
      ...row, change: compare({ ...row, isOpen: isOpen(only(entries, row.pension)) }, sum(only(old, row.pension))),
    })).sort(byPaid),
    earlier: month === monthOf(today) && before !== null ? entriesBetween(data, '0000-01', before, today).filter(({ record }) => record === null) : [],
    change: compare({ ...total, isOpen: isOpen(entries) }, sum(old)),
  };
}

/**
 * 한 해의 달마다의 합계와 연금마다의 합계(많은 것부터).
 * parts는 그래프의 몫으로 등록한 순서의 { pension, series, others }이고, 달마다의 parts도 같은 차례다. 색이 같은 다섯째부터는 하나로 모으고 others가 그 수다.
 */
export function yearDeposits(data, year, today) {
  const entries = entriesBetween(data, `${year}-01`, `${year}-12`, today);
  const rows = sumByPension(data, entries);
  const groups = [...new Set(rows.map(({ series }) => series))].map((series) => rows.filter((row) => row.series === series));
  const months = Array.from({ length: 12 }, (_, index) => {
    const month = `${year}-${String(index + 1).padStart(2, '0')}`;
    const own = entries.filter((entry) => entry.month === month);
    return { month, ...sum(own), parts: groups.map((group) => sum(own.filter(({ pension }) => group.some((row) => row.pension === pension)))) };
  });
  const parts = groups.map((group) => ({ pension: group[0].pension, series: group[0].series, others: group.length > 1 ? group.length : 0 }));
  return { months, parts, rows: rows.toSorted(byPaid), ...sum(entries) };
}

/** 받은 기록이 있는 해마다의 합계, 받은 달의 수와 그 평균, 연금마다의 몫(rows, 등록한 순서)과 지난해와의 차이. 올해는 다 들어온 달(until)까지만 같은 달끼리 견준다. */
export function yearTotals(data, today) {
  const years = [...new Set(data.deposits.filter(({ skipped }) => !skipped).map(({ month }) => month.slice(0, 4)))].sort().reverse();
  return years.map((year) => {
    const before = String(Number(year) - 1).padStart(4, '0');
    const all = entriesBetween(data, `${year}-01`, `${year}-12`, today);
    const open = all.filter(({ record }) => record === null).map(({ month }) => Number(month.slice(5)));
    const until = open.length > 0 ? Math.min(...open) - 1 : 12;
    const upTo = (name) => (until === 0 ? sum([]) : sum(entriesBetween(data, `${name}-01`, `${name}-${String(until).padStart(2, '0')}`, today)));
    const { paid } = sum(all);
    const paidMonths = new Set(all.filter(({ state, amount }) => state === 'done' && amount > 0).map(({ month }) => month)).size;
    return { year, before, until, paid, paidMonths, average: paidMonths > 0 ? Math.round(paid / paidMonths) : 0, rows: sumByPension(data, all), ...compare(upTo(year), upTo(before)) };
  });
}

/** 현황판: check는 연금마다 확인할 가장 이른 입금(more는 그 밖의 건수), planned는 연금마다 다음 입금. */
export function boardDeposits(data, today) {
  const check = [];
  const planned = [];
  for (const pension of data.pensions) {
    let first = null;
    for (const month of pendingMonths(data, pension)) {
      const entry = pendingEntry(pension, month, today);
      if (entry.state === 'planned') {
        planned.push(entry);
        break;
      }
      if (first) first.more += 1;
      else first = { ...entry, more: 0 };
    }
    if (first) check.push(first);
  }
  return { check: check.sort(byDate), planned: planned.sort(byDate) };
}

/** 연금의 그 달 입금. 확인했으면 기록이, 아니면 예정이 들어 있다. */
export function findDeposit(data, pensionId, month, today) {
  const pension = findEntry(data.pensions, pensionId);
  if (!pension) return null;
  const record = data.deposits.find((deposit) => deposit.pensionId === pensionId && deposit.month === month);
  return record ? recordEntry(pension, record) : pendingEntry(pension, month, today);
}

/** 그 달보다 앞서 금액을 적은 가장 가까운 입금. 없으면 null. */
export function previousDeposit(data, pensionId, month) {
  return data.deposits.filter((deposit) => deposit.pensionId === pensionId && deposit.month < month && deposit.amount !== null)
    .reduce((latest, deposit) => (latest === null || deposit.month > latest.month ? deposit : latest), null);
}

const setExpected = (data, pensionId, amount) => ({
  ...data, pensions: data.pensions.map((pension) => (pension.id === pensionId ? { ...pension, amount } : pension)),
});

/**
 * 입금을 확인하거나 이미 확인한 것을 고친다. fields는 { receivedDate, amount, bank, memo, skipped }이다.
 * keepAmount이면 이 금액을 다음 입금의 예상 금액으로도 쓴다.
 */
export function saveDeposit(data, pensionId, month, fields, keepAmount = false, id = newId()) {
  const pension = findEntry(data.pensions, pensionId);
  if (!pension) return failure('not-found', '연금을 찾을 수 없습니다.');
  const previous = data.deposits.find((deposit) => deposit.pensionId === pensionId && deposit.month === month);
  const deposit = { id: previous?.id ?? id, pensionId, month, dueDate: previous?.dueDate ?? payDate(pension, month).date, ...fields };
  const saved = {
    ...data,
    deposits: previous ? data.deposits.map((entry) => (entry === previous ? deposit : entry)) : [...data.deposits, deposit],
  };
  const isKept = keepAmount && !deposit.skipped && deposit.amount !== null;
  return { ok: true, deposit, previous: previous ?? null, before: pension.amount, data: isKept ? setExpected(saved, pensionId, deposit.amount) : saved };
}

/** 확인이나 건너뛰기를 취소한다. returns는 다시 확인할 입금으로 나오는지이다. */
export function removeDeposit(data, id) {
  const removed = data.deposits.find((deposit) => deposit.id === id);
  if (!removed) return failure('not-found', '입금 기록을 찾을 수 없습니다.');
  const after = { ...data, deposits: data.deposits.filter((deposit) => deposit !== removed) };
  const pension = findEntry(data.pensions, removed.pensionId);
  const returns = removed.month >= pension.startMonth && isPayMonth(pension, removed.month);
  return { ok: true, removed, returns, data: after };
}

/** saveDeposit을 되돌린다. saved는 그 결과다. 그 사이에 다시 고쳤으면 되돌리지 않는다. */
export function undoSaveDeposit(data, { deposit, previous, before }) {
  const now = data.deposits.find(({ id }) => id === deposit.id);
  if (JSON.stringify(now) !== JSON.stringify(deposit)) return failure('changed', '그 사이에 입금 기록이 바뀌어 되돌리지 않았습니다.');
  const deposits = previous ? data.deposits.map((entry) => (entry === now ? previous : entry)) : data.deposits.filter((entry) => entry !== now);
  const pension = findEntry(data.pensions, deposit.pensionId);
  const restored = { ...data, deposits };
  return { ok: true, data: pension.amount === deposit.amount ? setExpected(restored, pension.id, before) : restored };
}

/** 취소한 기록을 다시 넣는다. */
export function restoreDeposit(data, removed) {
  if (!findEntry(data.pensions, removed.pensionId)) return failure('not-found', '연금을 찾을 수 없습니다.');
  if (data.deposits.some(({ pensionId, month }) => pensionId === removed.pensionId && month === removed.month)) {
    return failure('changed', '그 사이에 같은 달의 입금을 확인해 되돌리지 않았습니다.');
  }
  return { ok: true, data: { ...data, deposits: [...data.deposits, removed] } };
}

/** 입금 확인 창의 입력 검사. */
export function parseDepositForm(values, today) {
  const errors = {};
  const amount = parseAmount(values.amount);
  if (amount.error) errors.amount = amount.error;
  if (!isValidDate(values.receivedDate)) errors.receivedDate = '실제로 들어온 날을 골라 주세요.';
  else if (values.receivedDate > today) errors.receivedDate = '들어온 날은 오늘이나 지난 날짜여야 합니다.';
  if (Object.keys(errors).length > 0) return { ok: false, errors };
  return { ok: true, fields: { receivedDate: values.receivedDate, amount: amount.value, bank: values.bank.trim() || null, memo: values.memo, skipped: false } };
}

// 처음에는 이번 달부터 챙긴다. 고칠 때는 지금까지의 달이 새 개시일과 주기에 맞으면 그대로 두고, 아니면 다음에 받을 달부터 새로 센다.
function trackedMonth(pension, today, previous, pendingMonth) {
  const first = firstPayMonth(pension);
  const isKept = previous !== null && previous.cycle === pension.cycle
    && (first === null || (previous.startMonth >= first && isEvery(first, previous.startMonth, pension.cycle)));
  if (isKept) return previous.startMonth;
  const from = previous === null ? monthOf(today) : pendingMonth ?? previous.startMonth;
  if (first === null || first >= from) return first ?? from;
  const past = monthNumber(from) - monthNumber(first);
  return nextMonth(first, Math.ceil(past / pension.cycle) * pension.cycle) ?? from;
}

/**
 * 연금의 입력 검사. previous는 고치기 전의 연금이나 null, pendingMonth는 그 연금에서 아직 확인하지 않은 가장 이른 달이다.
 * 개시일을 적지 않고 등록했던 연금은 비워 둔 채로 고칠 수 있다.
 */
export function parsePensionForm(values, today, previous = null, pendingMonth = null) {
  const errors = {};
  const name = values.name.trim();
  const phone = values.phone.trim();
  const years = values.guaranteeYears.trim();
  if (!values.kind) errors.kind = '연금 종류를 골라 주세요.';
  if (!name) errors.name = '연금 이름을 입력해 주세요.';
  if (phone && !isPhone(phone)) errors.phone = '전화번호는 숫자와 하이픈(-)으로 입력해 주세요.';
  if (values.startDate ? !isValidDate(values.startDate) : !previous || previous.startDate !== null) errors.startDate = '연금개시일을 골라 주세요.';
  else if (!values.startDate && years) errors.startDate = '보증 기간을 계산하려면 연금개시일을 골라 주세요.';
  if (!values.payDay) errors.payDay = '지급일을 골라 주세요.';
  if (years && !(/^\d+$/.test(years) && isGuaranteeYears(Number(years)))) errors.guaranteeYears = '1에서 100까지의 숫자로 입력해 주세요.';
  const amount = parseAmount(values.amount);
  if (amount.error) errors.amount = amount.error;
  const endMonth = values.period === 'fixed' ? values.endMonth : null;
  const terms = { startDate: values.startDate || null, payDay: Number(values.payDay), cycle: Number(values.cycle), endMonth };
  if (endMonth !== null && !isMonth(endMonth)) errors.endMonth = '마지막으로 받는 달을 골라 주세요.';
  else if (endMonth !== null && !errors.startDate && !errors.payDay && terms.startDate && endMonth < firstPayMonth(terms)) errors.endMonth = '마지막으로 받는 달이 처음 받는 달보다 빠릅니다.';
  if (Object.keys(errors).length > 0) return { ok: false, errors };
  return {
    ok: true,
    fields: {
      name, kind: values.kind, company: values.company.trim() || null, phone: phone ? formatPhone(phone) : null,
      ...terms, holidayRule: values.holidayRule, startMonth: trackedMonth(terms, today, previous, pendingMonth), guaranteeYears: years ? Number(years) : null,
      coverage: values.coverage,
      amount: amount.value, bank: values.bank.trim() || null, memo: values.memo, sensitive: values.sensitive,
    },
  };
}
