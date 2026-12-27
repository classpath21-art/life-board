// 일정 메뉴의 두 화면(목록과 흐름)이 함께 쓰는 제목과 바꾸는 버튼.

import { button, h } from './dom.js';

/** shown은 'list'나 'flow'. note는 제목 아래의 글이다. */
export function scheduleHeader(shown, actions, note = null) {
  const tab = (view, label) => button(label, () => { if (view !== shown) actions.schedule(view); }, { 'aria-pressed': String(view === shown) });
  return [
    h('header', { class: 'page-head' }, h('h1', { tabindex: '-1' }, '일정'), note),
    h('div', { class: 'choices pay-modes', role: 'group', 'aria-label': '보는 방법' }, tab('list', '목록'), tab('flow', '흐름')),
  ];
}
