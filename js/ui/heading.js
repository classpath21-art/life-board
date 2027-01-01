// 화면의 제목. 제목 앞에 그 화면을 여는 메뉴나 목록과 같은 그림을 붙인다.

import { todayLocal } from '../rules/dates.js';
import { button, h, svg } from './dom.js';
import { formatFullDate } from './format.js';
import { icon, iconBadge } from './icon.js';
import { showWeekday } from './weekday.js';

/** 앱 아이콘. 옆에 항상 앱 이름이 있다. */
export const appIcon = () => h('img', { class: 'app-icon', src: './icons/icon.svg', alt: '', width: 24, height: 24 });

/** 전체와 버전 화면의 맨 아래에 두는 저작권 표시. */
export const copyright = () => h('p', { class: 'copyright' }, '© 2026 ', appIcon(), ' 하루챙김 ', h('span', { lang: 'en' }, 'Life Board'));

/** 색 네모 그림과 같은 크기의 앱 아이콘. */
export const appBadge = () => h('img', { class: 'icon-badge', src: './icons/icon.svg', alt: '', width: 40, height: 40 });

// 앱 아이콘에서 온 언덕과 떠오르는 해. 화면의 너비에 맞춰 언덕만 늘이고 해는 늘이지 않는다.
const RAYS = [-90, -60, -30, 0, 30, 60, 90];

const hills = (...paths) => svg('svg', { class: 'scene-hills', viewBox: '0 0 360 24', preserveAspectRatio: 'none', 'aria-hidden': 'true' }, paths);
/** 안쪽 화면의 낮은 언덕. 해가 뜨는 첫 화면보다 한 단계 낮다. */
export const lowHills = () => hills(svg('path', { d: 'M0 16C60 4 140 5 225 18C270 9 325 8 360 13V24H0Z' }), svg('path', { d: 'M0 21C80 14 180 13 360 20V24H0Z' }));

/**
 * 화면 맨 위의 바탕. 읽는 것이 아니라 꾸밈이라 화면 읽기에서 뺀다.
 * 해가 보이면 아래 메뉴의 다섯 화면이고, 낮은 언덕만 보이면 그 안쪽 화면이다. tone은 안쪽 화면의 종류 색이다.
 */
function scene(tone, hasSun) {
  return h('div', { class: `scene tone-${tone}${hasSun ? ' has-sun' : ''}`, 'aria-hidden': 'true' },
    hasSun ? svg('svg', { class: 'sun-rise', viewBox: '0 0 32 16' },
      RAYS.map((angle) => svg('path', { d: 'M16 2v4', transform: `rotate(${angle} 16 16)` })), svg('circle', { cx: 16, cy: 16, r: 7.5 })) : null,
    hasSun ? hills(svg('path', { d: 'M0 14C70 0 150 4 235 18C280 10 330 8 360 12V24H0Z' }), svg('path', { d: 'M0 21C90 12 190 14 360 21V24H0Z' })) : lowHills());
}

/** picture는 메뉴와 같은 선 그림의 이름, 색 네모 그림의 [이름, 색], 또는 이미 만든 그림이다. notes는 제목 아래의 글이다. */
export function pageHead(picture, title, ...notes) {
  let drawing = picture;
  if (Array.isArray(picture)) drawing = iconBadge(...picture);
  else if (typeof picture === 'string') drawing = icon(picture);
  return h('header', { class: 'page-head' },
    scene(Array.isArray(picture) ? picture[1] : 'medicine', false),
    h('h1', { class: 'page-title', tabindex: '-1' }, drawing, h('span', {}, title)),
    ...notes);
}

/** 안쪽 화면의 제목 위에 두는 나가기 버튼. place는 돌아갈 화면의 이름이다. */
export function backTo(place, onclick) {
  return button([icon('next', 'back'), h('span', {}, place)], onclick, { class: 'back-to', 'aria-label': `${place} 화면으로 돌아가기` });
}

// "2027년 1월 1일 (금)"에서 요일만 색을 달리한다.
function todayText() {
  const today = todayLocal();
  const day = h('span', { class: 'weekday' });
  showWeekday(day, today);
  return [formatFullDate(today).replace(/\(.*$/, ''), day];
}

/** 아래 메뉴로 여는 다섯 화면의 제목. 오른쪽에 오늘 날짜가 있다. */
export function menuHead(picture, title) {
  const head = pageHead(picture, title, h('p', { class: 'today-date' }, todayText()));
  head.classList.add('menu-head');
  head.querySelector('.scene').replaceWith(scene('medicine', true));
  return head;
}

/** 제목을 다시 만들지 않는 화면에서 날짜만 오늘로 바꾼다. */
export function refreshToday(screen) {
  screen.querySelector('.today-date').replaceChildren(...todayText());
}
