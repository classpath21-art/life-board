// 은행이 쉬는 날: 주말, 공휴일, 대체공휴일, 노동절. 인터넷 없이 계산한다.
// 설날, 부처님오신날, 추석은 브라우저에 들어 있는 한국 음력으로 구한다. 임시공휴일과 선거일은 미리 알 수 없어 넣지 않는다.

import { addDays, weekday } from './dates.js';

const lunar = new Intl.DateTimeFormat('en-u-ca-dangi', { timeZone: 'UTC', month: 'numeric', day: 'numeric' });
const hasLunar = lunar.resolvedOptions().calendar === 'dangi';

// 음력 날짜는 해마다 정해진 기간 안에 있으므로 그 사이만 찾는다. 윤달은 '4bis/8'처럼 적혀 있어 맞지 않는다.
function findLunar(year, name, from, to) {
  if (!hasLunar) return null;
  for (let date = `${year}-${from}`; date !== null && date <= `${year}-${to}`; date = addDays(date, 1)) {
    if (lunar.format(new Date(`${date}T00:00:00Z`)) === name) return date;
  }
  return null;
}

const around = (date) => (date ? [addDays(date, -1), date, addDays(date, 1)] : []);

function build(year) {
  const seollal = around(findLunar(year, '1/1', '01-15', '02-28'));
  const chuseok = around(findLunar(year, '8/15', '09-01', '10-15'));
  const buddha = findLunar(year, '4/8', '04-20', '06-15');
  const on = (day) => `${year}-${day}`;
  const isNew = Number(year) >= 2026; // 노동절과 제헌절은 2026년부터 공휴일이다. 은행은 그전에도 노동절에 쉬었다.
  // 겹치면 대체공휴일이 생기는 날. 설날과 추석 연휴는 토요일과 겹쳐도 생기지 않는다.
  const long = [...seollal, ...chuseok];
  const single = [on('03-01'), on('05-05'), buddha, on('08-15'), on('10-03'), on('10-09'), on('12-25'), ...(isNew ? [on('05-01'), on('07-17')] : [])].filter(Boolean);
  const fixed = [on('01-01'), on('06-06'), on('05-01'), ...long, ...single];
  const closed = new Set(fixed);
  const counts = new Map();
  for (const date of [...long, ...single]) counts.set(date, (counts.get(date) ?? 0) + 1);
  for (const date of [...counts.keys()].sort()) {
    const day = weekday(date);
    const overlaps = day === 0 || counts.get(date) > 1 || (day === 6 && !long.includes(date));
    if (!overlaps) continue;
    let next = addDays(date, 1);
    while (weekday(next) === 0 || weekday(next) === 6 || closed.has(next)) next = addDays(next, 1);
    closed.add(next);
  }
  return closed;
}

const years = new Map();

/** 주말이나 공휴일이라 은행이 쉬면 true. */
export function isBankHoliday(date) {
  if (weekday(date) === 0 || weekday(date) === 6) return true;
  const year = date.slice(0, 4);
  if (!years.has(year)) years.set(year, build(year));
  return years.get(year).has(date);
}

/** 달력에서 색을 달리할 날: 'holiday' 공휴일, 'sunday', 'saturday', 아무것도 아니면 null. 일요일과 겹친 공휴일은 일요일이다. */
export function restDay(date) {
  const day = weekday(date);
  if (day === 0) return 'sunday';
  const year = date.slice(0, 4);
  if (!years.has(year)) years.set(year, build(year));
  if (years.get(year).has(date)) return 'holiday';
  return day === 6 ? 'saturday' : null;
}

/** 은행이 쉬는 날이면 step(-1은 앞, 1은 뒤)쪽의 가장 가까운 여는 날. 표현할 수 없으면 받은 날짜 그대로. */
export function toBankDay(date, step) {
  let day = date;
  while (isBankHoliday(day)) {
    day = addDays(day, step);
    if (day === null) return date;
  }
  return day;
}
