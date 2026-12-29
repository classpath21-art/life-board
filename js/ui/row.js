// 전체 화면, 첫 사용 안내처럼 그림, 제목, 설명을 한 줄에 담은 버튼.

import { button, h } from './dom.js';
import { icon, iconBadge } from './icon.js';

/** 누르면 화면을 열거나 바로 실행한다. picture는 아이콘의 이름이거나 이미 만든 그림이다. */
export function row(picture, tone, title, note, onclick) {
  return button([typeof picture === 'string' ? iconBadge(picture, tone) : picture, h('span', { class: 'row-text' }, h('strong', {}, title), h('span', { class: 'row-note' }, note)), icon('next', 'row-mark')],
    onclick, { class: 'row' });
}
