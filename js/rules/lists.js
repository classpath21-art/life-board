// 현황판과 전체 화면에 보일 일정을 고르고 순서를 정한다.

import { findClinic } from './clinics.js';
import { classifyDueDate } from './dates.js';

/**
 * 일정의 지금 상태. 'done' 완료, 'check' 날짜가 지나 확인이 필요함, 'today' 오늘,
 * 'taking' 복용 중(약만), 'planned' 아직 때가 되지 않음.
 */
export function itemStatus(item, today) {
  if (item.completedAt !== null) return 'done';
  if (item.dueDate < today) return 'check';
  if (item.type === 'medicine') return item.startDate <= today ? 'taking' : 'planned';
  return item.dueDate === today ? 'today' : 'planned';
}

function compareText(a, b) {
  if (a === b) return 0;
  return a < b ? -1 : 1;
}

// 급한 순서: 기한, 시간(없으면 뒤), 이름.
function byUrgency(a, b) {
  return compareText(a.dueDate, b.dueDate)
    || compareText(a.time ?? '99', b.time ?? '99')
    || compareText(a.title, b.title);
}

const BOARD_GROUP = { visit: 'visits', medicine: 'medicines', payment: 'payments' };

/**
 * 현황판의 묶음. 지난 일정과 오늘 일정은 종류와 상관없이 모으고, 그 뒤는 종류별로 나눈다.
 * 방문은 날짜가 멀어도 보여주고, 약과 납부는 30일보다 뒤이면 later에 건수만 센다.
 * within7은 1~7일 뒤 일정의 건수다. 각 묶음은 급한 순서다.
 */
export function groupBoard(items, today) {
  const groups = { overdue: [], today: [], visits: [], medicines: [], payments: [] };
  const later = { visits: 0, medicines: 0, payments: 0 };
  let within7 = 0;
  for (const item of items.filter((candidate) => candidate.completedAt === null).sort(byUrgency)) {
    const due = classifyDueDate(item.dueDate, today);
    const kind = BOARD_GROUP[item.type];
    if (due === 'within7') within7 += 1;
    if (due === 'overdue' || due === 'today') groups[due].push(item);
    else if (due === 'later' && kind !== 'visits') later[kind] += 1;
    else groups[kind].push(item);
  }
  return { groups, later, within7 };
}

/** 같은 종류의 최근 등록. 이름과 병원이 같으면 가장 나중 것만 남긴다. */
export function recentItems(items, type, limit = 5) {
  const seen = new Set();
  const recent = [];
  for (const item of items.filter((candidate) => candidate.type === type).reverse()) {
    const key = JSON.stringify([item.title, item.clinicId ?? null]);
    if (seen.has(key)) continue;
    seen.add(key);
    recent.push(item);
    if (recent.length === limit) break;
  }
  return recent;
}

/**
 * 전체 화면의 목록. state는 'check' 확인 필요(기한이 지남), 'active' 예정·복용 중(오늘 포함), 'done' 완료 이력.
 * 완료 이력은 최근에 완료한 순서, 나머지는 급한 순서. type이 'all'이면 모든 종류. 이름과 병원 이름에서 찾는다.
 */
export function filterItems(items, clinics, { state, type, query }, today) {
  const needle = query.trim().normalize('NFC').toLowerCase();
  const stateOf = (item) => {
    const status = itemStatus(item, today);
    return status === 'done' || status === 'check' ? status : 'active';
  };
  return items
    .filter((item) => stateOf(item) === state
      && (type === 'all' || item.type === type)
      && `${item.title}\n${findClinic(clinics, item.clinicId)?.name ?? ''}`.normalize('NFC').toLowerCase().includes(needle))
    .sort(state === 'done'
      ? (a, b) => compareText(b.completedAt, a.completedAt) || byUrgency(b, a)
      : byUrgency);
}
