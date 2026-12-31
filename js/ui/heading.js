// 화면의 제목. 제목 앞에 그 화면을 여는 메뉴나 목록과 같은 그림을 붙인다.

import { todayLocal } from '../rules/dates.js';
import { button, h } from './dom.js';
import { formatFullDate } from './format.js';
import { icon, iconBadge } from './icon.js';

/** 앱 아이콘. 옆에 항상 앱 이름이 있다. */
export const appIcon = () => h('img', { class: 'app-icon', src: './icons/icon.svg', alt: '', width: 24, height: 24 });

/** 색 네모 그림과 같은 크기의 앱 아이콘. */
export const appBadge = () => h('img', { class: 'icon-badge', src: './icons/icon.svg', alt: '', width: 40, height: 40 });

/** picture는 메뉴와 같은 선 그림의 이름, 색 네모 그림의 [이름, 색], 또는 이미 만든 그림이다. notes는 제목 아래의 글이다. */
export function pageHead(picture, title, ...notes) {
  let drawing = picture;
  if (Array.isArray(picture)) drawing = iconBadge(...picture);
  else if (typeof picture === 'string') drawing = icon(picture);
  return h('header', { class: 'page-head' },
    h('h1', { class: 'page-title', tabindex: '-1' }, drawing, h('span', {}, title)),
    ...notes);
}

/** 안쪽 화면의 제목 위에 두는 나가기 버튼. place는 돌아갈 화면의 이름이다. */
export function backTo(place, onclick) {
  return button([icon('next', 'back'), h('span', {}, place)], onclick, { class: 'back-to', 'aria-label': `${place} 화면으로 돌아가기` });
}

const todayText = () => [h('span', { class: 'today-word' }, '오늘 '), formatFullDate(todayLocal())];

/** 아래 메뉴로 여는 다섯 화면의 제목. 오른쪽에 오늘 날짜가 있다. action은 맨 끝에 둘 그림 버튼 하나이다. */
export function menuHead(picture, title, action = null) {
  const head = pageHead(picture, title, h('p', { class: 'today-date' }, todayText()));
  head.classList.add('menu-head');
  if (action) {
    head.classList.add('has-action');
    head.append(action);
  }
  return head;
}

/** 제목을 다시 만들지 않는 화면에서 날짜만 오늘로 바꾼다. */
export function refreshToday(screen) {
  screen.querySelector('.today-date').replaceChildren(...todayText());
}
