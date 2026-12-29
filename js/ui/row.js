// 그림, 제목, 설명을 한 줄에 담은 버튼과, 다른 화면으로 가는 버튼.

import { button, h } from './dom.js';
import { icon, iconBadge } from './icon.js';

/** 누르면 화면을 열거나 바로 실행한다. picture는 아이콘의 이름이거나 이미 만든 그림이다. */
export function row(picture, tone, title, note, onclick) {
  return button([typeof picture === 'string' ? iconBadge(picture, tone) : picture, h('span', { class: 'row-text' }, h('strong', {}, title), h('span', { class: 'row-note' }, note)), icon('next', 'row-mark')],
    onclick, { class: 'row' });
}

/** 다른 화면으로 가는 짧은 버튼. 전체 화면의 줄처럼 오른쪽에 꺾쇠가 있다. */
export function goTo(label, onclick) {
  return button([h('span', {}, label), icon('next', 'row-mark')], onclick, { class: 'go-to' });
}

/** 줄 전체를 누르는 곳에서 누르면 무엇을 하는지 알리는 글자. 버튼 안에 넣는다. */
export const rowAction = (label) => h('span', { class: 'row-edit' }, label, icon('next'));
