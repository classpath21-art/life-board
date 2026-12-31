// 흐름 화면: 진행 중인 일정을 줄로 묶고, 날짜를 가로 위치로 바꾼다.

import { visitDate } from './clinics.js';
import { addDays, addMonths, daysBetween } from './dates.js';
import { byUrgency, isInScope } from './lists.js';
import { isHidden, itemTitle } from './names.js';

const MAX_MONTHS = 3;
const MIN_DAYS = 14;

const earliest = (dates) => dates.reduce((a, b) => (a < b ? a : b));
const latest = (dates) => dates.reduce((a, b) => (a > b ? a : b));

/** 완료한 방문은 다녀온 날, 나머지는 기한. */
export function pointDate(item) {
  return item.type === 'visit' ? visitDate(item) : item.dueDate;
}

// 미완료가 하나라도 있는 묶음만 남기고, 건너뛴 납부는 뺀다. 이름을 숨긴 일정은 숨기지 않은 일정과 섞지 않는다.
function pointRows(data, type) {
  const rows = new Map();
  for (const item of data.items.filter((candidate) => candidate.type === type && !candidate.skipped).sort(byUrgency)) {
    const hidden = isHidden(item, data);
    const key = JSON.stringify([{ visit: item.clinicId, payment: item.payeeId, life: itemTitle(item, data) }[type], hidden]);
    if (!rows.has(key)) rows.set(key, { type, name: itemTitle(item, data), hidden, done: [], pending: [] });
    rows.get(key)[item.completedAt === null ? 'pending' : 'done'].push(item);
  }
  return [...rows.values()]
    .filter((row) => row.pending.length > 0)
    .sort((a, b) => byUrgency(a.pending[0], b.pending[0]));
}

/**
 * medicines는 미완료 약, visits는 병원별, payments는 납부 대상별, lives는 같은 생활 일정별 줄이다. 줄의 done과 pending은 기한 순서다.
 * 날짜 범위는 줄에 있는 일정에 맞추되 오늘 앞뒤로 14일보다 좁거나 3개월보다 넓지 않다.
 */
export function buildFlow({ items, ...rest }, today, scope = 'all') {
  const data = { ...rest, items: items.filter((item) => isInScope(item, scope)) };
  const medicines = data.items.filter((item) => item.type === 'medicine' && item.completedAt === null).sort(byUrgency);
  const visits = pointRows(data, 'visit');
  const payments = pointRows(data, 'payment');
  const lives = pointRows(data, 'life');
  const dates = [
    ...medicines.flatMap((item) => [item.startDate, item.dueDate]),
    ...[...visits, ...payments, ...lives].flatMap((row) => [...row.done, ...row.pending].map(pointDate)),
  ];
  const range = {
    start: latest([earliest([...dates, addDays(today, -MIN_DAYS)]), addMonths(today, -MAX_MONTHS)]),
    end: earliest([latest([...dates, addDays(today, MIN_DAYS)]), addMonths(today, MAX_MONTHS)]),
  };
  return { medicines, visits, payments, lives, range };
}

/** 날짜가 시작하는 자리(0~100). 하루의 가운데는 dayPart에 0.5를 준다. 범위 밖이면 양 끝으로 자른다. */
export function flowPosition(range, date, dayPart = 0) {
  const total = daysBetween(range.start, range.end) + 1;
  return Math.min(100, Math.max(0, ((daysBetween(range.start, date) + dayPart) / total) * 100));
}

export function inRange(range, date) {
  return date >= range.start && date <= range.end;
}

/** 범위 안에서 시작하는 달의 첫날들. */
export function monthStarts(range) {
  const starts = [];
  for (let date = `${range.start.slice(0, 8)}01`; date !== null && date <= range.end; date = addMonths(date, 1)) {
    if (date >= range.start) starts.push(date);
  }
  return starts;
}

/** 오늘이 복용 며칠째인지. 시작 전이면 0, 소진일이 지났으면 전체 일수. */
export function medicineDay(item, today) {
  return Math.min(item.days, Math.max(0, daysBetween(item.startDate, today) + 1));
}
