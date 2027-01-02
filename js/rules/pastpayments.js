// 지난 납부 한꺼번에 넣기: 한 해의 달마다 한 줄이고, 금액을 적은 달만 이미 낸 납부로 넣는다.

import { addMonths, isValidDate } from './dates.js';
import { parseAmount } from './form.js';
import { createItem } from './items.js';
import { nextPayment } from './payees.js';
import { monthOf } from './payments.js';

const isOwn = (item, payeeId, month) => item.payeeId === payeeId && monthOf(item.dueDate) === month;

// 처음에 채울 날. 다음 납부의 기준일, 없으면 가장 늦은 납부의 날, 그것도 없으면 말일이다.
function usualDay(items, payeeId) {
  const next = nextPayment(items, payeeId);
  const dates = items.filter((item) => item.payeeId === payeeId).map((item) => item.dueDate).sort();
  return (next?.repeat?.anchorDate ?? next?.dueDate ?? dates.at(-1) ?? '2000-01-31').slice(8);
}

/** year는 'YYYY'. 오늘이 있는 달까지만 { month: 'YYYY-MM', day: 처음에 채울 날, items: 그 달에 이미 있는 납부 }로 돌려준다. */
export function pastMonths(data, payeeId, year, today) {
  const first = `${year}-01-${usualDay(data.items, payeeId)}`;
  return Array.from({ length: 12 }, (_, index) => addMonths(first, index))
    .filter((date) => monthOf(date) <= monthOf(today))
    .map((date) => ({
      month: monthOf(date),
      day: String(Number(date.slice(8))),
      items: data.items.filter((item) => isOwn(item, payeeId, monthOf(date))),
    }));
}

/**
 * rows는 [{ month, day, amount }]이고 day와 amount는 입력한 글자다. 금액을 비운 줄은 넣지 않는다.
 * 성공: { ok: true, entries: [{ dueDate, amount }] }, 실패: { ok: false, errors: { 'YYYY-MM': { day나 amount: 쉬운 설명 } } }
 */
export function parsePastPayments(rows, today) {
  const errors = {};
  const entries = [];
  for (const { month, day, amount: text } of rows) {
    if (text.trim() === '') continue;
    const wrong = {};
    const amount = parseAmount(text);
    if (amount.error) wrong.amount = amount.error;
    const dueDate = `${month}-${day.trim().padStart(2, '0')}`;
    if (!isValidDate(dueDate)) wrong.day = '이 달에 없는 날입니다.';
    else if (dueDate > today) wrong.day = '아직 오지 않은 날입니다.';
    if (Object.keys(wrong).length > 0) errors[month] = wrong;
    else entries.push({ dueDate, amount: amount.value });
  }
  return Object.keys(errors).length > 0 ? { ok: false, errors } : { ok: true, entries };
}

/**
 * 납부기한에 낸 것으로 넣는다. 다음 납부는 만들지 않는다. 그 달에 이미 납부가 있으면 아무것도 넣지 않는다.
 * 최근 등록에서 불러올 때 지난 금액이 나오지 않도록 목록의 앞에 넣는다.
 */
export function addPastPayments(data, payeeId, entries, createId) {
  if (!data.payees.some((payee) => payee.id === payeeId)) {
    return { ok: false, error: { code: 'not-found', message: '납부 대상을 찾을 수 없습니다.' } };
  }
  const months = entries.map(({ dueDate }) => monthOf(dueDate));
  if (new Set(months).size < months.length || months.some((month) => data.items.some((item) => isOwn(item, payeeId, month)))) {
    return { ok: false, error: { code: 'duplicate-month', message: '이미 납부가 있는 달이 있어 넣지 않았습니다.' } };
  }
  const added = entries.map(({ dueDate, amount }) => ({
    ...createItem({ type: 'payment', payeeId, dueDate, amount }, createId?.()), completedAt: dueDate,
  }));
  return { ok: true, data: { ...data, items: [...added, ...data.items] }, added };
}

/** 넣은 그대로인 것만 목록에서 뺀다. kept는 그 사이에 고쳐서 남긴 건수다. */
export function removeUnchanged(list, added) {
  const originals = new Map(added.map((entry) => [entry.id, JSON.stringify(entry)]));
  const left = list.filter((entry) => originals.get(entry.id) !== JSON.stringify(entry));
  return { list: left, kept: left.filter((entry) => originals.has(entry.id)).length };
}

/** 한꺼번에 넣은 납부를 지운다. 그 사이에 고친 것은 남기고 kept로 건수를 알린다. */
export function removePastPayments(data, added) {
  const { list, kept } = removeUnchanged(data.items, added);
  return { ok: true, data: { ...data, items: list }, kept };
}

/**
 * 붙여넣은 글에서 찾은 { date, amount }를 달마다 한 줄에 나눈다. 앱이 한 달의 두 건을 더하거나 고르지 않고 asks로 묻게 한다.
 * slotOf('YYYY-MM')는 그 달의 { isSaved: 이미 넣은 달, isClosed: 넣을 수 없는 달, amount: 적혀 있는 금액이나 null, date: 붙여넣어 채운 날이면 그 날, ask: 묻고 있는 [{ date, amount }]나 null }이다.
 * { fills: [{ date, amount }], asks: [[{ date, amount }, …]], saved, closed, kept: 직접 적어 둔 달, repeated: 앞에서 찾은 것, blank: 금액을 모르는 것 }이고 뒤의 것들은 건수다.
 */
export function shareMonths(records, slotOf) {
  const result = { fills: [], asks: [], saved: 0, closed: 0, kept: 0, repeated: 0, blank: 0 };
  for (const month of [...new Set(records.map(({ date }) => monthOf(date)))].sort().reverse()) {
    const found = records.filter(({ date }) => monthOf(date) === month);
    const slot = slotOf(month);
    const before = slot.ask ?? (slot.date ? [{ date: slot.date, amount: slot.amount }] : []);
    const fresh = found.filter(({ date, amount }) => amount !== null && !before.some((entry) => entry.date === date));
    if (slot.isSaved) result.saved += found.length;
    else if (slot.isClosed) result.closed += found.length;
    else {
      result.blank += found.filter(({ amount }) => amount === null).length;
      result.repeated += found.length - fresh.length - found.filter(({ amount }) => amount === null).length;
      const all = [...before, ...fresh].sort((a, b) => (a.date < b.date ? -1 : 1));
      if (fresh.length === 0) continue;
      if (slot.amount !== null && !slot.date) result.kept += fresh.length;
      else if (all.length > 1) result.asks.push(all);
      else result.fills.push(all[0]);
    }
  }
  return result;
}
