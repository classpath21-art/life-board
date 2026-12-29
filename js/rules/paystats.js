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

// 지출 하나하나. key가 같은 것끼리 묶는다. 이름을 숨긴 납부는 종류로 묶을 때 종류와 분류를 비워 하나로 모은다.
function spendingEntries(data, by) {
  return [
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
}

const isPending = ({ pending }) => pending;
const sums = (entries) => ({
  paid: total(entries.filter((entry) => !isPending(entry))),
  left: total(entries.filter(isPending)),
  count: entries.length,
  missing: entries.filter(({ amount }) => amount === null).length,
});

const SPLIT_LIMIT = 4; // 그래프에서 따로 나누는 수. 더 많으면 색을 구별하기 어렵다.

// 앞의 넷은 하나씩, 나머지는 하나로 모은다. others는 하나로 모은 수이고, 모으지 않은 몫은 0이다.
function partsOf(ranks) {
  const rest = ranks.slice(SPLIT_LIMIT);
  return {
    parts: ranks.slice(0, SPLIT_LIMIT + 1).map((rank, index) => ({ ...rank, others: index === SPLIT_LIMIT && rest.length > 1 ? rest.length : 0 })),
    slots: new Map(ranks.map(({ key }, index) => [key, Math.min(index, SPLIT_LIMIT)])),
  };
}

/**
 * 달마다의 금액을 몫으로 나눈다. ranks는 key가 있는 큰 순서의 목록이다.
 * { parts: [{ ...rank, others }], months, previous, lastYear }. previous와 lastYear는 months의 달마다 이전 달과 지난해 같은 달이다.
 * 달은 { month, paid, left, count, missing, blocked, parts, rest }이고 parts는 위의 parts와 같은 차례다.
 * rest는 견주는 달에만 있어 몫이 없는 지출이고, blocked는 앞선 달의 납부를 끝내지 않아 이 달의 납부가 아직 생기지 않았을 수 있다는 뜻이다.
 */
function splitMonths(entries, months, ranks) {
  const { parts, slots } = partsOf(ranks);
  const sumMonth = (month) => {
    const sumOf = (own) => ({
      ...sums(own.filter(({ date }) => monthOf(date) === month)),
      blocked: own.some(({ pending, repeats, date }) => pending && repeats && monthOf(date) < month),
    });
    return {
      month, ...sumOf(entries), parts: parts.map((_, slot) => sumOf(entries.filter(({ key }) => slots.get(key) === slot))),
      rest: sumOf(entries.filter(({ key }) => !slots.has(key))),
    };
  };
  return {
    parts,
    months: months.map(sumMonth),
    previous: months.map((month) => sumMonth(monthsBefore(month, 1))),
    lastYear: months.map((month) => sumMonth(monthsBefore(month, 12))),
  };
}

const MEDICAL_KEYS = ['medical', 'treatment', 'medicine'];

/**
 * splitMonths의 index째 달을 이전 달(mode 'previous')이나 지난해 같은 달('lastYear')과 견준다.
 * { now, before, state, change, rows: [{ part, slot, now, before, state, change }] }. 두 달 모두 없는 몫은 넣지 않고, rest가 있으면 part가 null인 줄로 넣는다.
 * state는 compare의 것에 더해 'gone' 이 달의 기록 없음, 'future' 앞으로 올 달, 'open' 더 갈 수 있는 이번 달의 의료비다.
 */
export function monthCompare(split, index, mode, today) {
  const { parts } = split;
  const [now, before] = [split.months[index], split[mode][index]];
  const thisMonth = monthOf(today);
  const difference = (own, old, isMedical) => {
    if (now.month > thisMonth) return { state: 'future' };
    if (old.count === 0) return { state: 'none' };
    if (own.blocked) return { state: 'overdue' };
    if (isMedical && now.month === thisMonth) return { state: 'open' };
    if (own.count === 0) return { state: 'gone' };
    if (own.missing + old.missing > 0) return { state: 'missing' };
    const change = own.paid + own.left - old.paid - old.left;
    if (change === 0) return { state: 'same' };
    return { state: change > 0 ? 'more' : 'less', change: Math.abs(change) };
  };
  const isMedical = ({ key }) => MEDICAL_KEYS.includes(key);
  const row = (part, slot, own, old) => ({ part, slot, now: own, before: old, ...difference(own, old, part !== null && isMedical(part)) });
  return {
    now, before, ...difference(now, before, parts.length > 0 && parts.every(isMedical)),
    rows: [...parts.map((part, slot) => row(part, slot, now.parts[slot], before.parts[slot])), row(null, SPLIT_LIMIT, now.rest, before.rest)]
      .filter((entry) => entry.now.count + entry.before.count > 0),
  };
}

/**
 * 한 해를 지난해와 견준다. 올해는 두 해 모두 이번 달까지만 센다. 앞으로 올 해면 null이다.
 * { before: 'YYYY', until: 견준 마지막 달의 수, now, old, state, change, rows: [{ part, slot, now, before, state, change }] }.
 * now와 old는 sums의 결과이고, rows의 차례는 rankSpending과 같다. state는 compare의 것에 더해 'gone'은 이 해의 기록 없음이다.
 */
export function yearCompare(data, year, today, by) {
  const thisMonth = monthOf(today);
  if (year > thisMonth.slice(0, 4)) return null;
  const until = thisMonth.startsWith(year) ? thisMonth.slice(5) : '12';
  const before = String(Number(year) - 1).padStart(4, '0');
  const entries = spendingEntries(data, by);
  const { parts, slots } = partsOf(rankSpending(data, year, today, by));
  const inYear = (own, name) => own.filter(({ date }) => date.startsWith(name) && monthOf(date) <= `${name}-${until}`);
  const row = (own) => {
    const [now, old] = [inYear(own, year), inYear(own, before)];
    const blocked = own.some(({ pending, repeats, date }) => pending && repeats && monthOf(date) < `${year}-${until}`);
    return { now: sums(now), before: sums(old), ...(now.length === 0 && old.length > 0 ? { state: 'gone' } : compare(now, old, blocked)) };
  };
  const { before: old, ...whole } = row(entries);
  return {
    before, until: Number(until), ...whole, old,
    rows: [
      ...parts.map((part, slot) => ({ part, slot, ...row(entries.filter(({ key }) => slots.get(key) === slot)) })),
      { part: null, slot: SPLIT_LIMIT, ...row(entries.filter(({ key }) => !slots.has(key))) },
    ].filter((entry) => entry.now.count + entry.before.count > 0),
  };
}

/** 한 해의 달마다의 금액을 종류나 분류로 나눈다. 차례는 rankSpending과 같다. */
export function yearSplit(data, year, today, by) {
  const months = Array.from({ length: 12 }, (_, index) => `${year}-${String(index + 1).padStart(2, '0')}`);
  return splitMonths(spendingEntries(data, by), months, rankSpending(data, year, today, by));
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

  const entries = spendingEntries(data, by);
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

/** 한 해의 그래프에서 몫마다 쓰는 색의 차례. 묶음의 key에서 찾는다. 월별과 해마다의 막대도 이것을 따라 한 화면에서 같은 종류가 같은 색이 되게 한다. */
export const seriesOf = (data, year, today, by) => partsOf(rankSpending(data, year, today, by)).slots;

/** 한 달이나 한 해의 지출 금액을 색(seriesOf의 결과)마다 모은다. 색이 없는 것은 그 밖이다. [{ series, paid }] */
export function paidBySeries(data, period, slots, by) {
  const sorted = groupBy(spendingEntries(data, by).filter(({ date, pending }) => !pending && date.startsWith(period)), ({ key }) => slots.get(key) ?? SPLIT_LIMIT);
  return sorted.map(([series, own]) => ({ series, paid: total(own) })).filter(({ paid }) => paid > 0).sort((a, b) => a.series - b.series);
}

const BAR_GAP = 0.8; // 이어 붙인 막대에서 몫 사이의 틈(%)
const BAR_LEAST = 1; // 아무리 작은 금액도 보이게 하는 너비(%)

/** 이어 붙인 가로 막대의 자리(%). 아주 작은 몫도 보이게 하고, 그만큼 가장 큰 몫을 줄여 전체 길이를 지킨다. [{ series, start, width }] */
export function barParts(rows, all) {
  const shown = rows.filter(({ paid }) => paid > 0);
  if (shown.length === 0 || all <= 0) return [];
  const widths = shown.map(({ paid }) => Math.max((paid / all) * 100, BAR_LEAST));
  const full = (total(shown.map(({ paid }) => ({ amount: paid }))) / all) * 100;
  const excess = widths.reduce((sum, width) => sum + width, 0) + BAR_GAP * (shown.length - 1) - full;
  const largest = widths.indexOf(Math.max(...widths));
  widths[largest] = Math.max(widths[largest] - excess, BAR_LEAST);
  let start = 0;
  return shown.map(({ series }, index) => {
    const part = { series, start, width: widths[index] };
    start += widths[index] + BAR_GAP;
    return part;
  });
}

const byLateDue = (a, b) => (a.dueDate < b.dueDate ? 1 : -1);
const monthsBefore = (month, count) => monthOf(addMonths(`${month}-01`, -count) ?? '0000-00');

// 납부 대상마다 묶어 많이 낸 순서로.
const byPayee = (data, items) => groupBy(items, (item) => item.payeeId)
  .map(([payeeId, own]) => ({ payee: findEntry(data.payees, payeeId), total: total(own), items: own })).sort(byTotal);

/**
 * 납부 대상 하나의 목록에서 가장 많이 낸 것과 가장 적게 낸 것 { most, least }. items는 납부기한이 늦은 것부터다.
 * 아직 내지 않은 것과 금액을 적지 않은 것은 뺀다. 세 번보다 적게 냈거나 금액이 모두 같으면 null이다. 같은 금액이 여럿이면 가까운 것을 고른다.
 */
export function paidExtremes(items) {
  const paid = items.filter((item) => item.completedAt !== null && item.amount !== null);
  if (paid.length < 3) return null;
  const most = paid.reduce((best, item) => (item.amount > best.amount ? item : best));
  const least = paid.reduce((best, item) => (item.amount < best.amount ? item : best));
  return most.amount === least.amount ? null : { most, least };
}

// period가 달이면 그 달까지, 해면 그 해 12월까지(올해는 이번 달까지)의 열두 달.
function lastMonths(period, today) {
  const thisMonth = monthOf(today);
  let last = period;
  if (period.length === 4) last = thisMonth.startsWith(period) ? thisMonth : `${period}-12`;
  return Array.from({ length: 12 }, (_, index) => monthsBefore(last, 11 - index));
}

/**
 * 종류 하나의 12개월. period가 달이면 그 달까지, 지난해나 뒤의 해면 그 해 12월까지, 올해면 이번 달까지다.
 * 낸 것과 아직 내지 않은 것을 함께 세고, 이름을 숨긴 납부와 건너뛴 납부는 세지 않는다.
 * { months: [{ month, paid, left, count, missing }], total, left, missing, average, averageMonths, most, least, yearChange, split, payees }
 * average는 기록이 있고 금액을 모두 적은 달로만 정한다. most와 least는 그 가운데 모두 낸 달로만 정한다. 그런 달이 둘보다 적으면 null이다.
 * yearChange는 기록이 있는 마지막 달을 지난해 같은 달과 견준 { month, before, state, change }이다. 앞으로 올 달이면 null이다.
 * split은 이 종류 하나만 몫으로 둔 splitMonths의 결과다.
 * payees는 [{ payee, total, items }]로 많이 낸 순서이고, items는 납부기한이 늦은 것부터다.
 */
export function kindTrend(data, kindId, period, today) {
  const thisMonth = monthOf(today);
  const window = lastMonths(period, today);
  const own = data.items.filter((item) => item.type === 'payment' && !item.skipped && !isHidden(item, data)
    && payKindOf(data, findEntry(data.payees, item.payeeId))?.id === kindId);
  const isPaid = (item) => item.completedAt !== null;
  const isMissing = ({ amount }) => amount === null;
  const inMonth = (month) => own.filter((item) => monthOf(item.dueDate) === month);

  const months = window.map((month) => {
    const items = inMonth(month);
    return { month, paid: total(items.filter(isPaid)), left: total(items.filter((item) => !isPaid(item))), count: items.length, missing: items.filter(isMissing).length };
  });
  const shown = own.filter((item) => window.includes(monthOf(item.dueDate))).sort(byLateDue);

  const known = months.filter(({ count, missing }) => count > 0 && missing === 0)
    .map(({ month, paid, left }) => ({ month, amount: paid + left, isDone: inMonth(month).every(isPaid) }));
  const done = known.filter(({ isDone }) => isDone).map(({ month, amount }) => ({ month, amount }));
  const enough = known.length > 1;
  // 금액이 같은 달이 여럿이면 가까운 달을 고른다.
  const pick = (isBetter) => (done.length > 1 ? done.reduce((best, entry) => (isBetter(entry.amount, best.amount) ? entry : best)) : null);

  const recent = months.findLast(({ count }) => count > 0)?.month ?? null;
  let yearChange = null;
  if (recent !== null && recent <= thisMonth) {
    const before = monthsBefore(recent, 12);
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
    split: splitMonths(spendingEntries({ ...data, items: own }, 'kind'), window, [{ key: `kind-${kindId}`, category: null, kind: null, hidden: false }]),
    payees: byPayee(data, shown),
  };
}

/**
 * 분류 하나의 12개월을 종류로 나눈다. 기간은 kindTrend와 같다. category가 null이면 종류를 고르지 않은 납부다.
 * { months, parts, previous, lastYear, total, left, missing, kinds, payees, hidden, medical }. 앞의 넷은 splitMonths의 결과다.
 * kinds는 [{ key, kind, hidden, total, left }]로 큰 순서이고, 이름을 숨긴 납부는 종류를 알리지 않고 하나로 모은다.
 * payees는 종류를 고르지 않은 납부의 대상들이고, hidden은 이름을 숨긴 납부 { payee: null, total, items }이거나 null이다.
 * 의료비면 진료비와 약값으로 나누고 kinds가 비며, medical은 medicalByClinic의 결과다.
 */
export function categoryTrend(data, category, period, today) {
  const window = lastMonths(period, today);
  if (category === 'medical') {
    const visits = visitedIn(data.items, '').filter((visit) => window.includes(monthOf(visitDate(visit))));
    const medical = medicalByClinic(data, visits);
    // 견줄 달은 열두 달 밖에도 있으므로 모든 방문을 넣는다.
    const entries = visitedIn(data.items, '').flatMap((visit) => [['treatment', visit.treatmentCost], ['medicine', visit.medicineCost]]
      .filter(([, amount]) => amount !== null).map(([key, amount]) => ({ key, date: visitDate(visit), amount, pending: false })));
    const ranks = medical ? ['treatment', 'medicine'].filter((key) => medical[key] > 0).map((key) => ({ key, total: medical[key] })) : [];
    return { ...splitMonths(entries, window, ranks), total: medical?.total ?? 0, left: 0, missing: 0, kinds: [], payees: [], hidden: null, medical };
  }

  const every = data.items.filter((item) => item.type === 'payment' && !item.skipped
    && (payKindOf(data, findEntry(data.payees, item.payeeId))?.category ?? null) === category);
  const items = every.filter((item) => window.includes(monthOf(item.dueDate))).sort(byLateDue);
  const entries = spendingEntries({ ...data, items }, 'kind');
  const kinds = groupBy(entries, ({ key }) => key).map(([key, own]) => ({
    key, kind: own[0].kind, hidden: own[0].hidden, total: total(own), left: total(own.filter(isPending)),
  })).sort(byTotal);
  const hidden = items.filter((item) => isHidden(item, data));
  const { paid, left, missing } = sums(entries);
  return {
    ...splitMonths(spendingEntries({ ...data, items: every }, 'kind'), window, kinds), total: paid + left, left, missing, kinds,
    payees: category === null ? byPayee(data, items.filter((item) => !isHidden(item, data))) : [],
    hidden: hidden.length > 0 ? { payee: null, total: total(hidden), items: hidden } : null,
    medical: null,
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
