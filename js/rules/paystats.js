// 납부 통계: 달마다의 합계와 분류(대), 종류(중), 납부 대상(소)별 낸 돈. 월별 납부처럼 납부기한이 있는 달로 센다.

import { findEntry } from './catalog.js';
import { isHidden } from './names.js';
import { payKindOf } from './payees.js';

const total = (items) => items.reduce((sum, { amount }) => sum + (amount ?? 0), 0);
const byTotal = (a, b) => b.total - a.total;

/** year는 'YYYY'. months는 1월부터 12월까지의 낸 돈과 남은 돈이고, 건너뛴 납부는 세지 않는다. average는 낸 돈이 있는 달의 평균이다. */
export function yearPayments(items, year) {
  const members = items.filter((item) => item.type === 'payment' && !item.skipped && item.dueDate.startsWith(year));
  const isPaid = (item) => item.completedAt !== null;
  const months = Array.from({ length: 12 }, (_, index) => {
    const month = `${year}-${String(index + 1).padStart(2, '0')}`;
    const own = members.filter((item) => item.dueDate.startsWith(month));
    return { month, paid: total(own.filter(isPaid)), left: total(own.filter((item) => !isPaid(item))) };
  });
  const paid = total(members.filter(isPaid));
  const paidMonths = months.filter((month) => month.paid > 0).length;
  return {
    months,
    paid,
    left: total(members.filter((item) => !isPaid(item))),
    paidMonths,
    average: paidMonths > 0 ? Math.round(paid / paidMonths) : 0,
    missing: members.filter((item) => item.amount === null).length,
    count: members.length,
  };
}

function groupBy(items, keyOf) {
  const groups = new Map();
  for (const item of items) {
    const key = keyOf(item);
    groups.set(key, [...(groups.get(key) ?? []), item]);
  }
  return [...groups];
}

/**
 * period는 'YYYY'나 'YYYY-MM'. 낸 납부만 분류, 종류, 대상으로 묶어 많이 낸 순서로 돌려준다.
 * [{ category, total, kinds: [{ kind, hidden, total, payees: [{ payee, total, items }] }] }]
 * 종류를 고르지 않은 납부는 category와 kind가 null이다. 이름을 숨긴 납부는 종류도 대상도 나누지 않고 hidden 하나로 모은다.
 * items는 납부기한이 늦은 것부터다.
 */
export function paidByCategory(data, period) {
  const paid = data.items
    .filter((item) => item.type === 'payment' && item.completedAt !== null && !item.skipped && item.dueDate.startsWith(period))
    .sort((a, b) => (a.dueDate < b.dueDate ? 1 : -1));
  const kindOf = (item) => payKindOf(data, findEntry(data.payees, item.payeeId)) ?? null;
  return groupBy(paid, (item) => kindOf(item)?.category ?? null).map(([category, inCategory]) => ({
    category,
    total: total(inCategory),
    kinds: groupBy(inCategory, (item) => (isHidden(item, data) ? 'hidden' : kindOf(item))).map(([kind, inKind]) => ({
      kind: kind === 'hidden' ? null : kind,
      hidden: kind === 'hidden',
      total: total(inKind),
      payees: groupBy(inKind, (item) => (kind === 'hidden' ? null : item.payeeId)).map(([payeeId, items]) => ({
        payee: payeeId === null ? null : findEntry(data.payees, payeeId), total: total(items), items,
      })).sort(byTotal),
    })).sort(byTotal),
  })).sort(byTotal);
}
