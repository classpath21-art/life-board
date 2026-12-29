// 화면의 제목. 제목 앞에 그 화면을 여는 메뉴나 목록과 같은 그림을 붙인다.

import { h } from './dom.js';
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

const brand = () => h('p', { class: 'brand' }, appIcon(), h('span', {}, '하루챙김'), h('span', { class: 'brand-en', lang: 'en' }, 'Life Board'));

/** 아래 메뉴 다섯 화면의 제목. 오른쪽에 앱 아이콘과 이름을 붙인다. 안쪽 화면은 제목이 길어 붙이지 않는다. */
export function menuHead(picture, title, ...notes) {
  const head = pageHead(picture, title, brand(), ...notes);
  head.classList.add('menu-head');
  return head;
}
