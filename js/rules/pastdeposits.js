// 지난 입금 한꺼번에 넣기: 한 해의 받는 달마다 한 줄이고, 금액을 적은 달만 이미 들어온 입금으로 넣는다.

import { findEntry } from './catalog.js';
import { newId } from './items.js';
import { removeUnchanged } from './pastpayments.js';
import { firstPayMonth, isPayMonth, payDate } from './pensions.js';

const failure = (code, message) => ({ ok: false, error: { code, message } });
const monthOf = (date) => date.slice(0, 7);

/**
 * year는 'YYYY'. 처음 받은 달부터 예정일이 지난 달까지 { month, day: 처음에 채울 날, record: 이미 있는 기록이나 null }로 돌려준다.
 * 쉬는 날을 피한 날이 다른 달이면 기본 지급일을 채운다.
 */
export function pastDepositMonths(data, pensionId, year, today) {
  const pension = findEntry(data.pensions, pensionId);
  if (!pension) return [];
  return Array.from({ length: 12 }, (_, index) => `${year}-${String(index + 1).padStart(2, '0')}`).flatMap((month) => {
    const record = data.deposits.find((deposit) => deposit.pensionId === pensionId && deposit.month === month) ?? null;
    const { base, date } = payDate(pension, month);
    if (record === null && (!isPayMonth(pension, month) || date > today)) return [];
    return [{ month, day: String(Number((monthOf(date) === month ? date : base).slice(8))), record }];
  });
}

/** 넣을 수 있는 가장 이른 해. 개시일을 모르면 null. */
export function firstPastYear(pension) {
  return firstPayMonth(pension)?.slice(0, 4) ?? null;
}

/** entries는 parsePastPayments가 돌려준 것이고 dueDate가 들어온 날이다. 그 달에 이미 기록이 있으면 아무것도 넣지 않는다. */
export function addPastDeposits(data, pensionId, entries, createId = newId) {
  const pension = findEntry(data.pensions, pensionId);
  if (!pension) return failure('not-found', '연금을 찾을 수 없습니다.');
  const months = entries.map(({ dueDate }) => monthOf(dueDate));
  if (new Set(months).size < months.length || data.deposits.some((deposit) => deposit.pensionId === pensionId && months.includes(deposit.month))) {
    return failure('duplicate-month', '이미 입금 기록이 있는 달이 있어 넣지 않았습니다.');
  }
  const added = entries.map(({ dueDate, amount }) => ({
    id: createId(), pensionId, month: monthOf(dueDate), dueDate: payDate(pension, monthOf(dueDate)).date, receivedDate: dueDate, amount, bank: null, memo: '', skipped: false,
  }));
  return { ok: true, data: { ...data, deposits: [...data.deposits, ...added] }, added };
}

/** 한꺼번에 넣은 입금을 지운다. 그 사이에 고친 것은 남기고 kept로 건수를 알린다. */
export function removePastDeposits(data, added) {
  const { list, kept } = removeUnchanged(data.deposits, added);
  return { ok: true, data: { ...data, deposits: list }, kept };
}
