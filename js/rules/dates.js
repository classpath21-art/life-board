// 날짜 규칙. 날짜는 모두 'YYYY-MM-DD' 문자열로 주고받는다.
// 날짜 사이의 계산은 시간대와 서머타임의 영향을 받지 않도록 UTC 일수로만 한다.

const DAY_MS = 86400000;

function pad(number, length) {
  return String(number).padStart(length, '0');
}

function toText(year, month, day) {
  return `${pad(year, 4)}-${pad(month, 2)}-${pad(day, 2)}`;
}

function parts(text) {
  return text.split('-').map(Number);
}

function toDayNumber(text) {
  const [year, month, day] = parts(text);
  return Date.UTC(year, month - 1, day) / DAY_MS;
}

// 표현할 수 없는 날짜(9999년 초과 등)이면 null.
function fromDayNumber(dayNumber) {
  const date = new Date(dayNumber * DAY_MS);
  const text = toText(date.getUTCFullYear(), date.getUTCMonth() + 1, date.getUTCDate());
  return isValidDate(text) ? text : null;
}

function lastDayOfMonth(year, month) {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

/** 실제로 존재하는 'YYYY-MM-DD' 날짜인지 확인한다. */
export function isValidDate(text) {
  if (typeof text !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(text)) return false;
  const [year, month, day] = parts(text);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

/** 기기의 현지 날짜로 오늘을 구한다. */
export function todayLocal(now = new Date()) {
  return toText(now.getFullYear(), now.getMonth() + 1, now.getDate());
}

/** 기기의 현지 시각 HH:MM. */
export function timeLocal(now = new Date()) {
  return [now.getHours(), now.getMinutes()].map((number) => String(number).padStart(2, '0')).join(':');
}

/** from에서 to까지의 일수. to가 더 이르면 음수. */
export function daysBetween(from, to) {
  return toDayNumber(to) - toDayNumber(from);
}

/** 표현할 수 없는 날짜가 되면 null. */
export function addDays(date, days) {
  return fromDayNumber(toDayNumber(date) + days);
}

/** 대상 달에 같은 일이 없으면 그 달의 말일. 표현할 수 없는 날짜가 되면 null. */
export function addMonths(date, months) {
  const [year, month, day] = parts(date);
  const total = year * 12 + (month - 1) + months;
  const newYear = Math.floor(total / 12);
  const newMonth = (total % 12) + 1;
  const text = toText(newYear, newMonth, Math.min(day, lastDayOfMonth(newYear, newMonth)));
  return isValidDate(text) ? text : null;
}

export function endOfMonth(date) {
  const [year, month] = parts(date);
  return toText(year, month, lastDayOfMonth(year, month));
}

function stepMonths(repeat) {
  if (repeat.kind === 'monthly') return 1;
  if (repeat.kind === 'yearly') return 12;
  return repeat.months; // everyNMonths
}

// 기준일에서 index번째 회차. 직전 회차가 아니라 항상 기준일에서 계산해야
// 2월에 28일로 당겨진 일정이 3월에 31일로 돌아온다.
function occurrence(repeat, index) {
  return repeat.kind === 'weekly'
    ? addDays(repeat.anchorDate, index * 7)
    : addMonths(repeat.anchorDate, index * stepMonths(repeat));
}

function occurrenceIndex(repeat, dueDate) {
  if (repeat.kind === 'weekly') return daysBetween(repeat.anchorDate, dueDate) / 7;
  const [anchorYear, anchorMonth] = parts(repeat.anchorDate);
  const [year, month] = parts(dueDate);
  return ((year - anchorYear) * 12 + (month - anchorMonth)) / stepMonths(repeat);
}

/** dueDate가 기준일에서 시작한 반복 회차 중 하나인지 확인한다. */
export function isOccurrence(repeat, dueDate) {
  const index = occurrenceIndex(repeat, dueDate);
  return Number.isInteger(index) && index >= 0 && occurrence(repeat, index) === dueDate;
}

/** dueDate 바로 다음 회차의 기한. 오늘이나 완료일은 보지 않는다. 표현할 수 없으면 null. */
export function nextDueDate(repeat, dueDate) {
  return occurrence(repeat, occurrenceIndex(repeat, dueDate) + 1);
}

/**
 * 개월 수를 달력의 실제 일수로 바꾼다. 11월 14일부터 2개월이면 1월 13일까지 61일.
 * 끝나는 달에 같은 일이 없으면 말일로 센다. 표현할 수 없으면 null.
 */
export function daysForMonths(startDate, months) {
  const next = addMonths(startDate, months);
  return next === null ? null : daysBetween(startDate, next);
}

/** 약 소진일 = 시작일 + 일수 - 1일. */
export function medicineEndDate(startDate, days) {
  return addDays(startDate, days - 1);
}

/** 오늘을 포함한 약의 남은 일수. 시작 전이면 전체 일수, 소진일이 지났으면 0. */
export function medicineDaysLeft(item, today) {
  const from = today < item.startDate ? item.startDate : today;
  return Math.max(0, daysBetween(from, item.dueDate) + 1);
}

/** 'overdue' | 'today' | 'within7' | 'within30' | 'later' */
export function classifyDueDate(dueDate, today) {
  const days = daysBetween(today, dueDate);
  if (days < 0) return 'overdue';
  if (days === 0) return 'today';
  if (days <= 7) return 'within7';
  if (days <= 30) return 'within30';
  return 'later';
}

/** 이번 달 말일까지 기한인 미완료 납부의 합계. 밀린 금액을 포함하고 금액이 없으면 0으로 센다. */
export function remainingPaymentTotal(items, today) {
  const end = endOfMonth(today);
  return items
    .filter((item) => item.type === 'payment' && item.completedAt === null && item.dueDate <= end)
    .reduce((sum, item) => sum + (item.amount ?? 0), 0);
}

/** 요일. 0은 일요일, 6은 토요일. */
export function weekday(date) {
  return new Date(toDayNumber(date) * DAY_MS).getUTCDay();
}
