// 현황판과 일정 목록에 보일 일정을 고르고 순서를 정한다.

import { findEntry } from './catalog.js';
import { classifyDueDate, daysBetween } from './dates.js';
import { kindWords, lifeKindOf } from './life.js';
import { itemTitle } from './names.js';

/**
 * 일정의 지금 상태. 'done' 완료, 'skipped' 건너뜀(납부만), 'check' 날짜가 지나 확인이 필요함, 'today' 오늘,
 * 'taking' 복용 중(약만), 'planned' 아직 때가 되지 않음.
 */
export function itemStatus(item, today) {
  if (item.completedAt !== null) return item.skipped ? 'skipped' : 'done';
  if (item.dueDate < today) return 'check';
  if (item.type === 'medicine') return item.startDate <= today ? 'taking' : 'planned';
  return item.dueDate === today ? 'today' : 'planned';
}

function compareText(a, b) {
  if (a === b) return 0;
  return a < b ? -1 : 1;
}

/** 급한 순서: 기한, 시간(없으면 뒤), 방문 목적. */
export function byUrgency(a, b) {
  return compareText(a.dueDate, b.dueDate)
    || compareText(a.time ?? '99', b.time ?? '99')
    || compareText(a.title, b.title);
}

/** 생활 일정과 그 밖의 일정(병원·약·납부)을 골라 볼 때 넣을 것인지. scope는 'all', 'care', 'life'나 종류 하나이다. */
export const isInScope = (item, scope) => scope === 'all' || (scope === 'care' ? item.type !== 'life' : item.type === scope);

export const hasLife = (items) => items.some(({ type }) => type === 'life');

const BOARD_GROUP = { visit: 'visits', medicine: 'medicines', payment: 'payments', life: 'lives' };

/**
 * 현황판의 묶음. 지난 일정과 오늘 일정은 종류와 상관없이 모으고, 그 뒤는 종류별로 나눈다.
 * 방문과 약, 생활은 날짜가 멀어도 보여주고, 납부는 30일보다 뒤이면 laterPayments에 건수만 세고 laterDate에 가장 빠른 날을 담는다.
 * 각 묶음은 급한 순서다.
 */
export function groupBoard(items, today) {
  const groups = { overdue: [], today: [], visits: [], medicines: [], payments: [], lives: [] };
  let laterPayments = 0;
  let laterDate = null;
  for (const item of items.filter((candidate) => candidate.completedAt === null).sort(byUrgency)) {
    const due = classifyDueDate(item.dueDate, today);
    if (due === 'overdue' || due === 'today') groups[due].push(item);
    else if (due === 'later' && item.type === 'payment') {
      laterPayments += 1;
      laterDate ??= item.dueDate;
    } else groups[BOARD_GROUP[item.type]].push(item);
  }
  return { groups, laterPayments, laterDate };
}

const NEAR_DAYS = 7;

/** 현황판의 이번 달에 넣을 날짜인지. 월말에 다음 달 초의 일정을 놓치지 않게 앞으로 7일은 달이 바뀌어도 넣는다. */
export const isThisMonth = (date, today) => date.slice(0, 7) === today.slice(0, 7) || daysBetween(today, date) <= NEAR_DAYS;

/** 같은 종류의 최근 등록. 이름과 병원, 납부 대상이 같으면 가장 나중 것만 남긴다. */
export function recentItems(items, type, limit = 5) {
  const seen = new Set();
  const recent = [];
  for (const item of items.filter((candidate) => candidate.type === type).reverse()) {
    const key = JSON.stringify([item.title, item.medicineId ?? null, item.clinicId ?? null, item.payeeId ?? null, item.lifeKindId ?? null]);
    if (seen.has(key)) continue;
    seen.add(key);
    recent.push(item);
    if (recent.length === limit) break;
  }
  return recent;
}

/**
 * 일정 화면의 목록. state는 'check' 확인 필요(기한이 지남), 'active' 예정·복용 중(오늘 포함), 'done' 완료 이력.
 * 완료 이력은 최근에 완료한 순서, 나머지는 급한 순서. type은 종류나 'all'(모두), 'care'(생활이 아닌 것)이다. 이름과 병원, 납부 기관에서 찾는다.
 */
export function filterItems(data, { state, type, query }, today) {
  const needle = query.trim().normalize('NFC').toLowerCase();
  const stateOf = (item) => {
    const status = itemStatus(item, today);
    if (status === 'skipped') return 'done';
    return status === 'done' || status === 'check' ? status : 'active';
  };
  return data.items
    .filter((item) => stateOf(item) === state
      && isInScope(item, type)
      && [item.title, itemTitle(item, data), findEntry(data.clinics, item.clinicId)?.name ?? '',
        findEntry(data.payees, item.payeeId)?.organization ?? '',
        ...(findEntry(data.clinics, item.clinicId)?.aliases ?? []), ...(findEntry(data.payees, item.payeeId)?.aliases ?? []), item.type === 'life' ? kindWords(lifeKindOf(data, item)) : ''].join('\n').normalize('NFC').toLowerCase().includes(needle))
    .sort(state === 'done'
      ? (a, b) => compareText(b.completedAt, a.completedAt) || byUrgency(b, a)
      : byUrgency);
}
