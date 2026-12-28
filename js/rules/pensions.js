// 연금과 입금: 입금 예정일, 확인할 입금, 입금 확인과 취소, 달과 해의 합계.
// 저장하는 것은 연금 정보와 확인한 입금뿐이다. 아직 확인하지 않은 입금은 연금 정보로 그때그때 계산한다.

import { createCatalog, findEntry } from './catalog.js';
import { isPhone, formatPhone } from './clinics.js';
import { addMonths, endOfMonth, isValidDate } from './dates.js';
import { parseAmount } from './form.js';
import { toBankDay } from './holidays.js';
import { isMonth, newId } from './items.js';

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

/** 한 달의 입금. 달은 실제로 받은 날이 아니라 기본 지급일이 있는 달이다. earlier는 앞선 달의 확인하지 않은 입금. */
export function monthDeposits(data, month, today) {
  const entries = entriesBetween(data, month, month, today);
  const before = nextMonth(month, -1);
  const total = sum(entries);
  const isOpen = entries.some(({ state }) => state !== 'done' && state !== 'skipped');
  return {
    entries, ...total, before,
    earlier: month === monthOf(today) && before !== null ? entriesBetween(data, '0000-01', before, today).filter(({ record }) => record === null) : [],
    change: compare({ ...total, isOpen }, before === null ? sum([]) : sum(entriesBetween(data, before, before, today))),
  };
}

/** 한 해의 달마다의 합계와 연금마다의 합계(많은 것부터). */
export function yearDeposits(data, year, today) {
  const entries = entriesBetween(data, `${year}-01`, `${year}-12`, today);
  const months = Array.from({ length: 12 }, (_, index) => {
    const month = `${year}-${String(index + 1).padStart(2, '0')}`;
    return { month, ...sum(entries.filter((entry) => entry.month === month)) };
  });
  const rows = data.pensions.map((pension) => ({ pension, ...sum(entries.filter((entry) => entry.pension === pension)) }))
    .filter(({ count }) => count > 0).sort((a, b) => b.paid - a.paid || b.left - a.left);
  return { months, rows, ...sum(entries) };
}

/** 받은 기록이 있는 해마다의 합계와 지난해와의 차이. 올해는 다 들어온 달(until)까지만 같은 달끼리 견준다. */
export function yearTotals(data, today) {
  const years = [...new Set(data.deposits.filter(({ skipped }) => !skipped).map(({ month }) => month.slice(0, 4)))].sort().reverse();
  return years.map((year) => {
    const before = String(Number(year) - 1).padStart(4, '0');
    const all = entriesBetween(data, `${year}-01`, `${year}-12`, today);
    const open = all.filter(({ record }) => record === null).map(({ month }) => Number(month.slice(5)));
    const until = open.length > 0 ? Math.min(...open) - 1 : 12;
    const upTo = (name) => (until === 0 ? sum([]) : sum(entriesBetween(data, `${name}-01`, `${name}-${String(until).padStart(2, '0')}`, today)));
    return { year, before, until, paid: sum(all).paid, ...compare(upTo(year), upTo(before)) };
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
  const returns = removed.month >= pension.startMonth && (pension.endMonth === null || removed.month <= pension.endMonth)
    && (monthNumber(removed.month) - monthNumber(pension.startMonth)) % pension.cycle === 0;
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

/**
 * 연금의 입력 검사. previous는 고치기 전의 연금이나 null, shownMonth는 처음에 보여준 '다음에 받을 달'이다.
 * 그 달과 주기를 그대로 두면 시작한 달도 그대로 두어, 지난 입금을 취소했을 때 다시 나오게 한다.
 */
export function parsePensionForm(values, previous = null, shownMonth = null) {
  const errors = {};
  const name = values.name.trim();
  const phone = values.phone.trim();
  const cycle = Number(values.cycle);
  if (!values.kind) errors.kind = '연금 종류를 골라 주세요.';
  if (!name) errors.name = '연금 이름을 입력해 주세요.';
  if (!values.payDay) errors.payDay = '기본 지급일을 골라 주세요.';
  if (!isMonth(values.startMonth)) errors.startMonth = '다음에 받을 달을 골라 주세요.';
  const amount = parseAmount(values.amount);
  if (amount.error) errors.amount = amount.error;
  if (values.period === 'fixed' && !isMonth(values.endMonth)) errors.endMonth = '마지막으로 받는 달을 골라 주세요.';
  else if (values.period === 'fixed' && !errors.startMonth && values.endMonth < values.startMonth && values.startMonth !== shownMonth) {
    errors.endMonth = '마지막으로 받는 달이 다음에 받을 달보다 빠릅니다.';
  }
  if (values.guaranteeMonth && !isMonth(values.guaranteeMonth)) errors.guaranteeMonth = '달을 확인해 주세요.';
  if (phone && !isPhone(phone)) errors.phone = '전화번호는 숫자와 하이픈(-)으로 입력해 주세요.';
  if (Object.keys(errors).length > 0) return { ok: false, errors };
  const isSame = previous !== null && values.startMonth === shownMonth && cycle === previous.cycle;
  return {
    ok: true,
    fields: {
      name, kind: values.kind, company: values.company.trim() || null, phone: phone ? formatPhone(phone) : null,
      payDay: Number(values.payDay), holidayRule: values.holidayRule, startMonth: isSame ? previous.startMonth : values.startMonth, cycle,
      endMonth: values.period === 'fixed' ? values.endMonth : null, guaranteeMonth: values.guaranteeMonth || null,
      amount: amount.value, bank: values.bank.trim() || null, memo: values.memo, sensitive: values.sensitive,
    },
  };
}
