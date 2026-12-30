// 선으로 그린 아이콘. 항상 글자 옆에 두고 화면 읽기에서는 뺀다.

import { h, svg } from './dom.js';

const RAYS = 'M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6L7 7M17 17l1.4 1.4M18.4 5.6L17 7M7 17l-1.4 1.4';
const HORIZON = 'M3 18h18M6.5 18a5.5 5.5 0 0 1 11 0M4 12l1.5 1M20 12l-1.5 1';
const RING = 'M12 3a9 9 0 1 1 0 18 9 9 0 0 1 0-18z';

const PATHS = {
  board: 'M4 11l8-7 8 7v9h-5v-6H9v6H4z',
  flow: 'M4 6h9M8 12h12M4 18h7',
  list: 'M9 6h11M9 12h11M9 18h11M4 6h.1M4 12h.1M4 18h.1',
  add: `${RING}M12 8v8M8 12h8`,
  settings: `M12 8.8a3.2 3.2 0 1 1 0 6.4 3.2 3.2 0 0 1 0-6.4z${RAYS}`,
  morning: `${HORIZON}M12 9V4M9.5 6.5L12 4l2.5 2.5`,
  noon: `M12 8a4 4 0 1 1 0 8 4 4 0 0 1 0-8z${RAYS}`,
  evening: `${HORIZON}M12 4v5M9.5 6.5L12 9l2.5-2.5`,
  bedtime: 'M20 14.5A8.5 8.5 0 0 1 9.5 4 8.5 8.5 0 1 0 20 14.5z',
  hospital: 'M5 21V6l7-3 7 3v15zM12 8v6M9 11h6M10 21v-3h4v3',
  pill: 'M5.3 18.7a4.2 4.2 0 0 1 0-6l7.4-7.4a4.2 4.2 0 0 1 6 6l-7.4 7.4a4.2 4.2 0 0 1-6 0zM9 9l6 6',
  card: 'M5.5 5h13A2.5 2.5 0 0 1 21 7.5v9a2.5 2.5 0 0 1-2.5 2.5h-13A2.5 2.5 0 0 1 3 16.5v-9A2.5 2.5 0 0 1 5.5 5zM3 10h18M7 15h4',
  wallet: 'M17 8V5H6.5A2.5 2.5 0 0 0 4 7.5V17a2.5 2.5 0 0 0 2.5 2.5H20V8H6.5M16 13.7h.1',
  bank: 'M4 9l8-5 8 5zM6.5 9v8M12 9v8M17.5 9v8M4 20h16M5 17h14',
  plus: 'M12 5v14M5 12h14',
  check: 'M5 12.5l4.5 4.5L19 7.5',
  clock: `${RING}M12 7v5l3.5 2`,
  calendar: 'M6.5 5h11A2.5 2.5 0 0 1 20 7.5v10a2.5 2.5 0 0 1-2.5 2.5h-11A2.5 2.5 0 0 1 4 17.5v-10A2.5 2.5 0 0 1 6.5 5zM4 10h16M8 3v4M16 3v4',
  repeat: 'M4 11a7 7 0 0 1 12-4l3 3M19 5v5h-5M20 13a7 7 0 0 1-12 4l-3-3M5 19v-5h5',
  note: 'M6 3h9l4 4v14H6zM9 11h7M9 15h7',
  folder: 'M3 19V6h6l2 2.5h10V19z',
  save: 'M12 4v11M8 11l4 4 4-4M4 19h16',
  restore: 'M12 15V4M8 8l4-4 4 4M4 19h16',
  help: `${RING}M9.6 9.6a2.5 2.5 0 1 1 3.6 2.2c-.8.4-1.2 1-1.2 1.9M12 16.8h.1`,
  info: `${RING}M12 11v5M12 8h.1`,
  trash: 'M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13',
  camera: 'M8.5 6l1.5-2h4l1.5 2H19a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2zM12 9a3.5 3.5 0 1 1 0 7 3.5 3.5 0 0 1 0-7z',
  speaker: 'M4 9.5v5h3.5l4.5 4v-13l-4.5 4zM15.5 9a4 4 0 0 1 0 6M18 6.5a8 8 0 0 1 0 11',
  stop: 'M7.5 7h9v10h-9z',
  mic: 'M12 3a3 3 0 0 1 3 3v5a3 3 0 0 1-6 0V6a3 3 0 0 1 3-3zM5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21M8.5 21h7',
  phone: 'M8 3h8a1.5 1.5 0 0 1 1.5 1.5v15A1.5 1.5 0 0 1 16 21H8a1.5 1.5 0 0 1-1.5-1.5v-15A1.5 1.5 0 0 1 8 3zM11 18h2',
  lock: 'M6.5 11h11A1.5 1.5 0 0 1 19 12.5v7a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 5 19.5v-7A1.5 1.5 0 0 1 6.5 11zM8 11V7.5a4 4 0 0 1 8 0V11M12 15v2',
  touch: 'M9 11.5V5a2 2 0 0 1 4 0v5.5l5 1.2a2 2 0 0 1 1.5 2.3L18.5 21h-8l-5-5.5a1.7 1.7 0 0 1 2.4-2.4L9 14',
  finger: 'M5 11a7 7 0 0 1 14 0v3M8.5 19c.8-2 .8-5 .8-8.5a2.7 2.7 0 0 1 5.4 0c0 4 0 7-1.2 10.5M12 11c0 4.5-.4 7-1.5 10M5 14.5V17M18.7 17l-.5 2.5',
  food: 'M3 11h18a9 9 0 0 1-6 8.5V21H9v-1.5A9 9 0 0 1 3 11zM9.5 7.5c0-1.5 1-1.5 1-3.5M14 7.5c0-1.5 1-1.5 1-3.5',
  letters: 'M4 6h7.5c0 5.5-2.2 9.5-7 12M16.5 4v16M16.5 11.5H20',
  search: 'M10.5 4a6.5 6.5 0 1 1 0 13 6.5 6.5 0 0 1 0-13zM15.3 15.3L20 20',
  down: 'M5 9l7 7 7-7',
  folds: 'M7 9l5-5 5 5M7 15l5 5 5-5',
  next: 'M9 5l7 7-7 7',
  star: 'M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.9-5.2-2.8-5.2 2.8 1-5.9L3.5 9.7l5.9-.8z',
};

export function icon(name, className = '') {
  return svg('svg', { class: `icon ${className}`.trim(), viewBox: '0 0 24 24', 'aria-hidden': 'true' }, svg('path', { d: PATHS[name] }));
}

/** 옅은 색을 깐 아이콘. tone은 css의 tone- 클래스이고, 없으면 종류 색을 쓴다. */
export function iconBadge(name, tone = null) {
  return h('span', { class: `icon-badge${tone ? ` tone-${tone}` : ''}` }, icon(name));
}
