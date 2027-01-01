// 요일의 색. 토요일은 파랑, 일요일과 공휴일은 빨강이다. 공휴일은 색만으로 알리지 않게 휴일이라고도 쓴다.
// 다섯 메뉴의 오늘 날짜와 날짜를 적는 칸에만 쓴다. 일정의 날짜에는 쓰지 않는다. 거기서 빨강은 지났다는 뜻이다.

import { restDay } from '../rules/holidays.js';
import { formatWeekday } from './format.js';

/** element에 "(금·휴일)"처럼 요일을 쓴다. date가 null이면 비운다. */
export function showWeekday(element, date) {
  const rest = date && restDay(date);
  const day = date && formatWeekday(date);
  element.textContent = date ? `(${day}${rest === 'holiday' ? '·휴일' : ''})` : '';
  element.setAttribute('aria-label', date ? `${day}요일${rest === 'holiday' ? ' 휴일' : ''}` : '');
  for (const name of ['sunday', 'saturday', 'holiday']) element.classList.toggle(`is-${name}`, rest === name);
}
