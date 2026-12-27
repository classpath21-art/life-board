// 월별 지출: 납부는 납부기한이 있는 달로 묶고 합계를 낸다. 낸 날이 다른 달이어도 기한의 달에 센다. 병원비는 다녀온 달에 센다.

import { byUrgency, itemStatus } from './lists.js';
import { medicalTotal, visitedIn } from './medical.js';

export const monthOf = (date) => date.slice(0, 7);

/**
 * month는 'YYYY-MM'. 묶음은 check 확인 필요, planned 예정(오늘 포함), done 냄, skipped 건너뜀이고 급한 순서다.
 * visits는 그 달에 다녀온 방문이고, 병원비를 적지 않은 것도 들어 있다.
 * paid는 낸 납부와 병원비, left는 내지 않은 돈이고 건너뛴 납부는 세지 않는다. missing은 금액을 적지 않은 납부의 수다.
 * earlier는 앞선 달의 아직 내지 않은 납부로, 합계에 넣지 않는다.
 */
export function monthPayments(items, month, today) {
  const payments = items.filter((item) => item.type === 'payment').sort(byUrgency);
  const groups = { check: [], planned: [], done: [], skipped: [] };
  for (const item of payments.filter(({ dueDate }) => monthOf(dueDate) === month)) {
    const status = itemStatus(item, today);
    groups[status === 'today' ? 'planned' : status].push(item);
  }
  const sum = (members) => members.reduce((total, { amount }) => total + (amount ?? 0), 0);
  const visits = visitedIn(items, month);
  const pending = [...groups.check, ...groups.planned];
  const earlier = payments.filter((item) => item.completedAt === null && monthOf(item.dueDate) < month);
  return {
    groups,
    visits,
    paid: sum(groups.done) + medicalTotal(visits),
    left: sum(pending),
    missing: [...groups.done, ...pending].filter(({ amount }) => amount === null).length,
    earlier,
    earlierTotal: sum(earlier),
  };
}

/** 같은 대상을 이보다 앞서 낸 것 중 납부기한이 가장 늦은 것. 건너뛴 것은 빼고, 없으면 null. */
export function previousPayment(items, payment) {
  return items
    .filter((item) => item.payeeId === payment.payeeId && item.type === 'payment'
      && item.completedAt !== null && !item.skipped && item.dueDate < payment.dueDate)
    .reduce((last, item) => (last === null || item.dueDate > last.dueDate ? item : last), null);
}
