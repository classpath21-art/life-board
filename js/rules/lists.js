// 현황판과 일정 목록에 보일 일정을 고르고 순서를 정한다.

import { findEntry } from './catalog.js';
import { classifyDueDate } from './dates.js';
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

const BOARD_GROUP = { visit: 'visits', medicine: 'medicines', payment: 'payments' };

/**
 * 현황판의 묶음. 지난 일정과 오늘 일정은 종류와 상관없이 모으고, 그 뒤는 종류별로 나눈다.
 * 방문과 약은 날짜가 멀어도 보여주고, 납부는 30일보다 뒤이면 laterPayments에 건수만 센다.
 * 각 묶음은 급한 순서다.
 */
export function groupBoard(items, today) {
  const groups = { overdue: [], today: [], visits: [], medicines: [], payments: [] };
  let laterPayments = 0;
  for (const item of items.filter((candidate) => candidate.completedAt === null).sort(byUrgency)) {
    const due = classifyDueDate(item.dueDate, today);
    if (due === 'overdue' || due === 'today') groups[due].push(item);
    else if (due === 'later' && item.type === 'payment') laterPayments += 1;
    else groups[BOARD_GROUP[item.type]].push(item);
  }
  return { groups, laterPayments };
}

/**
 * 현황판의 숫자. medicines는 복용 완료하지 않은 약에서 시작 전인 약을 뺀 수,
 * clinics는 미완료 방문이 있거나 그 약을 처방한 병원의 수다.
 */
export function boardCounts(items, today) {
  const pending = items.filter((item) => item.completedAt === null);
  const medicines = pending.filter((item) => item.type === 'medicine' && item.startDate <= today);
  const visits = pending.filter((item) => item.type === 'visit');
  const clinicIds = new Set([...visits, ...medicines].map((item) => item.clinicId).filter((id) => id !== null));
  return { clinics: clinicIds.size, medicines: medicines.length };
}

/** 같은 종류의 최근 등록. 이름과 병원, 납부 대상이 같으면 가장 나중 것만 남긴다. */
export function recentItems(items, type, limit = 5) {
  const seen = new Set();
  const recent = [];
  for (const item of items.filter((candidate) => candidate.type === type).reverse()) {
    const key = JSON.stringify([item.title, item.medicineId ?? null, item.clinicId ?? null, item.payeeId ?? null]);
    if (seen.has(key)) continue;
    seen.add(key);
    recent.push(item);
    if (recent.length === limit) break;
  }
  return recent;
}

/**
 * 일정 화면의 목록. state는 'check' 확인 필요(기한이 지남), 'active' 예정·복용 중(오늘 포함), 'done' 완료 이력.
 * 완료 이력은 최근에 완료한 순서, 나머지는 급한 순서. type이 'all'이면 모든 종류. 이름과 병원, 납부 기관에서 찾는다.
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
      && (type === 'all' || item.type === type)
      && [item.title, itemTitle(item, data), findEntry(data.clinics, item.clinicId)?.name ?? '',
        findEntry(data.payees, item.payeeId)?.organization ?? ''].join('\n').normalize('NFC').toLowerCase().includes(needle))
    .sort(state === 'done'
      ? (a, b) => compareText(b.completedAt, a.completedAt) || byUrgency(b, a)
      : byUrgency);
}
