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

/** 미완료 일정을 기한 구분별로 묶는다. 각 묶음은 급한 순서다. */
export function groupPending(items, today) {
  const groups = { overdue: [], today: [], within7: [], within30: [], later: [] };
  for (const item of items.filter((candidate) => candidate.completedAt === null).sort(byUrgency)) {
    groups[classifyDueDate(item.dueDate, today)].push(item);
  }
  return groups;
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

/** 미완료는 급한 순서, 완료 이력은 최근에 완료한 순서. type이 'all'이면 모든 종류. 이름과 병원 이름에서 찾는다. */
export function filterItems(items, clinics, { completed, type, query }) {
  const needle = query.trim().normalize('NFC').toLowerCase();
  return items
    .filter((item) => (item.completedAt !== null) === completed
      && (type === 'all' || item.type === type)
      && `${item.title}\n${findClinic(clinics, item.clinicId)?.name ?? ''}`.normalize('NFC').toLowerCase().includes(needle))
    .sort(completed
      ? (a, b) => compareText(b.completedAt, a.completedAt) || byUrgency(b, a)
      : byUrgency);
}
