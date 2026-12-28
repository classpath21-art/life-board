// 지출 통계: 달마다의 합계와 분류(대), 종류(중), 납부 대상(소)별 지출 금액. 납부는 납부기한이, 병원비는 다녀온 날이 있는 달로 센다.

import { findEntry } from './catalog.js';
import { visitDate } from './clinics.js';
import { addMonths } from './dates.js';
import { hasCost, medicalByClinic, medicalTotal, visitCost, visitedIn } from './medical.js';
import { isHidden } from './names.js';
import { payKindOf } from './payees.js';
import { monthOf } from './payments.js';

const total = (items) => items.reduce((sum, { amount }) => sum + (amount ?? 0), 0);
const byTotal = (a, b) => b.total - a.total;

/** year는 'YYYY'. months는 1월부터 12월까지의 지출 금액(납부와 병원비)과 납부할 금액이고, 건너뛴 납부는 세지 않는다. average는 지출 금액이 있는 달의 평균이다. */
export function yearPayments(items, year) {
  const members = items.filter((item) => item.type === 'payment' && !item.skipped && item.dueDate.startsWith(year));
  const isPaid = (item) => item.completedAt !== null;
  const months = Array.from({ length: 12 }, (_, index) => {
    const month = `${year}-${String(index + 1).padStart(2, '0')}`;
    const own = members.filter((item) => item.dueDate.startsWith(month));
    return { month, paid: total(own.filter(isPaid)) + medicalTotal(visitedIn(items, month)), left: total(own.filter((item) => !isPaid(item))) };
  });
  const visits = visitedIn(items, year).filter(hasCost);
  const paid = total(members.filter(isPaid)) + medicalTotal(visits);
  const paidMonths = months.filter((month) => month.paid > 0).length;
  return {
    months,
    paid,
    left: total(members.filter((item) => !isPaid(item))),
    paidMonths,
    average: paidMonths > 0 ? Math.round(paid / paidMonths) : 0,
    missing: members.filter((item) => item.amount === null).length,
    count: members.length + visits.length,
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
 * 병원비가 있으면 { category: 'medical', total, medical }도 넣는다. medical은 medicalByClinic의 결과다.
 */
export function paidByCategory(data, period) {
  const paid = data.items
    .filter((item) => item.type === 'payment' && item.completedAt !== null && !item.skipped && item.dueDate.startsWith(period))
    .sort((a, b) => (a.dueDate < b.dueDate ? 1 : -1));
  const kindOf = (item) => payKindOf(data, findEntry(data.payees, item.payeeId)) ?? null;
  const medical = medicalByClinic(data, period);
  const payments = groupBy(paid, (item) => kindOf(item)?.category ?? null).map(([category, inCategory]) => ({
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
  }));
  return [...payments, ...(medical ? [{ category: 'medical', total: medical.total, medical }] : [])].sort(byTotal);
}

/**
 * 두 기간을 견준다. 잘못 읽히기 쉬운 때는 금액 대신 견주지 않는 까닭을 돌려준다.
 * 'more', 'less', 'same'이면 change가 차이이고, 'none' 앞 기간의 기록 없음, 'missing' 금액을 적지 않은 납부가 있음,
 * 'overdue' 앞의 납부를 끝내지 않아 이 기간의 납부가 아직 생기지 않았을 수 있음, 'few' 앞 기간의 기록이 있는 달이 더 적음.
 */
function compare(now, before, blocked) {
  const monthCount = (entries) => new Set(entries.map(({ date }) => monthOf(date))).size;
  if (blocked) return { state: 'overdue' };
  if (before.length === 0) return { state: 'none' };
  if ([...now, ...before].some(({ amount }) => amount === null)) return { state: 'missing' };
  if (monthCount(before) < monthCount(now)) return { state: 'few' };
  const change = total(now) - total(before);
  if (change === 0) return { state: 'same' };
  return { state: change > 0 ? 'more' : 'less', change: Math.abs(change) };
}

/**
 * 금액이 큰 순서. 낸 것과 아직 내지 않은 것을 함께 센다. by는 'kind'나 'category', period는 'YYYY'나 'YYYY-MM'이다.
 * [{ key, category, kind, hidden, total, left, change }]. left는 total 가운데 아직 내지 않은 금액이다.
 * 의료비는 category가 'medical'인 하나이고, 종류로 묶을 때 이름을 숨긴 납부는 분류도 알리지 않고 hidden 하나로 모은다.
 * change는 월별이면 지난달, 연별이면 지난해와 견준 것이다. 올해는 이번 달까지를 지난해의 같은 달까지와 견준다.
 * 앞으로 올 기간과, 아직 더 갈 수 있는 이번 달의 의료비는 견주지 않아 null이다.
 */
export function rankSpending(data, period, today, by) {
  const thisMonth = monthOf(today);
  const isYear = period.length === 4;
  const isNow = thisMonth.startsWith(period);
  const until = isYear && !isNow ? `${period}-12` : (isYear ? thisMonth : period);
  const shift = isYear ? -12 : -1;
  const from = isYear ? `${period}-01` : period;
  const back = (month) => monthOf(addMonths(`${month}-01`, shift) ?? '0000-00');
  const [beforeFrom, beforeUntil] = [back(from), back(until)];

  const entries = [
    ...data.items.filter((item) => item.type === 'payment' && !item.skipped).map((item) => {
      const kind = payKindOf(data, findEntry(data.payees, item.payeeId)) ?? null;
      const hidden = by === 'kind' && isHidden(item, data);
      const category = kind?.category ?? null;
      let key = by === 'kind' ? `kind-${kind?.id ?? ''}` : `category-${category ?? ''}`;
      if (hidden) key = 'hidden';
      return { key, category: hidden ? null : category, kind: hidden || by !== 'kind' ? null : kind, hidden,
        date: item.dueDate, amount: item.amount, pending: item.completedAt === null, repeats: item.repeat !== null };
    }),
    ...visitedIn(data.items, '').filter(hasCost).map((visit) => ({ key: 'medical', category: 'medical', kind: null, hidden: false,
      date: visitDate(visit), amount: visitCost(visit), pending: false, repeats: false })),
  ];
  const between = (own, first, last) => own.filter(({ date }) => monthOf(date) >= first && monthOf(date) <= last);

  return groupBy(entries, ({ key }) => key).map(([key, own]) => {
    const shown = own.filter(({ date }) => date.startsWith(period));
    const blocked = own.some(({ pending, repeats, date }) => pending && repeats && monthOf(date) < until);
    const skips = period > thisMonth || (key === 'medical' && !isYear && isNow);
    const now = between(own, from, until);
    return {
      key, category: own[0].category, kind: own[0].kind, hidden: own[0].hidden, count: shown.length,
      total: total(shown), left: total(shown.filter(({ pending }) => pending)),
      change: skips || now.length === 0 ? null : compare(now, between(own, beforeFrom, beforeUntil), blocked),
    };
  }).filter(({ count }) => count > 0).sort(byTotal);
}

/**
 * 종류 하나의 12개월. period가 달이면 그 달까지, 지난해나 뒤의 해면 그 해 12월까지, 올해면 이번 달까지다.
 * 낸 것과 아직 내지 않은 것을 함께 세고, 이름을 숨긴 납부와 건너뛴 납부는 세지 않는다.
 * { months: [{ month, paid, left, count, missing }], total, left, missing, average, averageMonths, most, least, yearChange, payees }
 * average, most, least는 기록이 있고 금액을 모두 적은 달로만 정하고, 그런 달이 둘보다 적으면 null이다.
 * yearChange는 기록이 있는 마지막 달을 지난해 같은 달과 견준 { month, before, state, change }이다. 앞으로 올 달이면 null이다.
 * payees는 [{ payee, total, items }]로 많이 낸 순서이고, items는 납부기한이 늦은 것부터다.
 */
export function kindTrend(data, kindId, period, today) {
  const thisMonth = monthOf(today);
  let last = period;
  if (period.length === 4) last = thisMonth.startsWith(period) ? thisMonth : `${period}-12`;
  const back = (month, count) => monthOf(addMonths(`${month}-01`, -count) ?? '0000-00');
  const own = data.items.filter((item) => item.type === 'payment' && !item.skipped && !isHidden(item, data)
    && payKindOf(data, findEntry(data.payees, item.payeeId))?.id === kindId);
  const isPaid = (item) => item.completedAt !== null;
  const isMissing = ({ amount }) => amount === null;
  const inMonth = (month) => own.filter((item) => monthOf(item.dueDate) === month);

  const months = Array.from({ length: 12 }, (_, index) => {
    const month = back(last, 11 - index);
    const items = inMonth(month);
    return { month, paid: total(items.filter(isPaid)), left: total(items.filter((item) => !isPaid(item))), count: items.length, missing: items.filter(isMissing).length };
  });
  const shown = own.filter((item) => monthOf(item.dueDate) >= months[0].month && monthOf(item.dueDate) <= last)
    .sort((a, b) => (a.dueDate < b.dueDate ? 1 : -1));

  const known = months.filter(({ count, missing }) => count > 0 && missing === 0)
    .map(({ month, paid, left }) => ({ month, amount: paid + left }));
  const enough = known.length > 1;
  // 금액이 같은 달이 여럿이면 가까운 달을 고른다.
  const pick = (isBetter) => (enough ? known.reduce((best, entry) => (isBetter(entry.amount, best.amount) ? entry : best)) : null);

  const recent = months.findLast(({ count }) => count > 0)?.month ?? null;
  let yearChange = null;
  if (recent !== null && recent <= thisMonth) {
    const before = back(recent, 12);
    const entries = (month) => inMonth(month).map(({ dueDate, amount }) => ({ date: dueDate, amount }));
    const blocked = own.some((item) => !isPaid(item) && item.repeat !== null && monthOf(item.dueDate) < recent);
    yearChange = { month: recent, before, ...compare(entries(recent), entries(before), blocked) };
  }

  return {
    months,
    total: total(shown),
    left: total(shown.filter((item) => !isPaid(item))),
    missing: shown.filter(isMissing).length,
    average: enough ? Math.round(total(known) / known.length) : null,
    averageMonths: known.length,
    most: pick((amount, best) => amount >= best),
    least: pick((amount, best) => amount <= best),
    yearChange,
    payees: groupBy(shown, (item) => item.payeeId)
      .map(([payeeId, items]) => ({ payee: findEntry(data.payees, payeeId), total: total(items), items })).sort(byTotal),
  };
}

/** 지출 금액이 있는 해마다의 합계를 가까운 해부터 돌려준다. [{ year, paid, paidMonths, average }] */
export function yearTotals(items) {
  const years = new Set([
    ...items.filter((item) => item.type === 'payment' && item.completedAt !== null).map((item) => item.dueDate.slice(0, 4)),
    ...visitedIn(items, '').map((visit) => visitDate(visit).slice(0, 4)),
  ]);
  return [...years].sort().reverse().map((year) => {
    const { paid, paidMonths, average } = yearPayments(items, year);
    return { year, paid, paidMonths, average };
  }).filter(({ paid }) => paid > 0);
}
