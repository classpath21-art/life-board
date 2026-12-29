// 다음 달의 납부 예정. 다음 회차는 앞의 납부를 끝내야 생기므로, 아직 생기지 않은 것은 내는 주기로 짐작한다. 병원비는 짐작하지 않는다.

import { findEntry } from './catalog.js';
import { addMonths, nextDueDate } from './dates.js';
import { isHidden } from './names.js';
import { payKindOf } from './payees.js';
import { monthOf } from './payments.js';

/** 이번 달의 다음 달. 'YYYY-MM' */
export const nextMonthOf = (today) => monthOf(addMonths(`${monthOf(today)}-01`, 1) ?? today);

// 이 달에 내야 할 회차의 납부기한들. 이미 등록된 것은 그대로, 나머지는 반복에서 이어지는 회차다.
function dueDatesIn(data, item, month) {
  const dates = monthOf(item.dueDate) === month ? [item.dueDate] : [];
  // 완료를 취소해도 남겨 둔 다음 회차가 있으면 그 회차에서 이어진다.
  if (item.repeat === null || data.items.some(({ id }) => id === item.nextId)) return dates;
  const endDate = findEntry(data.payees, item.payeeId)?.endDate ?? null;
  let date = nextDueDate(item.repeat, item.dueDate);
  while (date !== null && monthOf(date) <= month && (endDate === null || date <= endDate)) {
    if (monthOf(date) === month) dates.push(date);
    date = nextDueDate(item.repeat, date);
  }
  return dates;
}

/**
 * 납부 하나의 예정 금액과 정한 근거 { amount, basis }.
 * basis는 'entered' 등록한 금액, 'lastYear' 지난해 같은 달에 낸 금액, 'last' 지난번에 낸 금액, 'none' 금액을 모름이다.
 */
function estimate(data, item, dueDate) {
  const varies = findEntry(data.payees, item.payeeId)?.varies || item.amount === null;
  // 다음 회차의 금액은 앞의 것을 그대로 옮긴 것이라, 다르면 사용자가 고쳐 적은 것이다.
  const isCopied = data.items.some(({ nextId, amount }) => nextId === item.id && amount === item.amount);
  const isWritten = item.dueDate === dueDate && item.amount !== null && !isCopied;
  if (!varies || isWritten) return { amount: item.amount, basis: 'entered' };

  const paid = data.items.filter((other) => other.type === 'payment' && other.payeeId === item.payeeId && other.completedAt !== null
    && !other.skipped && other.amount !== null && other.dueDate < dueDate);
  const latest = (list) => list.reduce((last, other) => (last === null || other.dueDate > last.dueDate ? other : last), null);
  const lastYear = monthOf(addMonths(`${monthOf(dueDate)}-01`, -12) ?? '0000-00');
  const same = latest(paid.filter((other) => monthOf(other.dueDate) === lastYear));
  if (same) return { amount: same.amount, basis: 'lastYear' };
  const last = latest(paid);
  if (last) return { amount: last.amount, basis: 'last' };
  return { amount: item.amount, basis: item.amount === null ? 'none' : 'entered' };
}

/**
 * month('YYYY-MM')에 낼 납부의 예정. 이미 낸 것과 건너뛴 것은 넣지 않는다.
 * { total, count, missing, differs, kinds }. missing은 금액을 모르는 수이고, differs는 등록된 납부의 금액과 다르게 짐작한 것이 있다는 뜻이다.
 * kinds는 [{ key, kind, category, hidden, total, count, bases }]로 큰 순서이고, 이름을 숨긴 납부는 종류를 알리지 않고 하나로 모은다.
 */
export function forecastMonth(data, month) {
  const entries = data.items.filter((item) => item.type === 'payment' && item.completedAt === null)
    .flatMap((item) => dueDatesIn(data, item, month).map((dueDate) => ({ item, dueDate, ...estimate(data, item, dueDate) })));
  const kinds = new Map();
  for (const { item, amount, basis } of entries) {
    const hidden = isHidden(item, data);
    const kind = hidden ? null : payKindOf(data, findEntry(data.payees, item.payeeId)) ?? null;
    const key = hidden ? 'hidden' : `kind-${kind?.id ?? ''}`;
    const row = kinds.get(key) ?? { key, kind, category: kind?.category ?? null, hidden, total: 0, count: 0, bases: [] };
    kinds.set(key, { ...row, total: row.total + (amount ?? 0), count: row.count + 1, bases: row.bases.includes(basis) ? row.bases : [...row.bases, basis] });
  }
  return {
    total: entries.reduce((sum, { amount }) => sum + (amount ?? 0), 0),
    count: entries.length,
    missing: entries.filter(({ amount }) => amount === null).length,
    differs: entries.some(({ item, dueDate, amount }) => item.dueDate === dueDate && item.amount !== amount),
    kinds: [...kinds.values()].sort((a, b) => b.total - a.total),
  };
}
