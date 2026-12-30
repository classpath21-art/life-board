// 입력 화면과 창에서 덜 쓰는 선택 칸을 모아 접어 두는 자리. 이름은 어디서나 더 적기이고, 저장 버튼 바로 위에 둔다.

import { h } from './dom.js';
import { foldToggle } from './fold.js';

/**
 * summary는 안에 든 칸의 이름을 나열한 글, fields는 { 이름: 칸 }, onHide()는 접을 때 부른다.
 * 접혀 있어도 적어 둔 것의 개수를 알리고, 저장할 때 함께 읽는다.
 */
export function createMoreFields(id, summary, fields, { onHide = () => {} } = {}) {
  const all = Object.values(fields);
  const count = h('span', { class: 'fold-count' });
  const area = h('div', { class: 'more-area', id, hidden: true }, all.map(({ element }) => element));
  const label = h('span', { class: 'more-label' }, h('span', { class: 'more-title' }, '더 적기 ', count), h('span', { class: 'more-summary' }, summary));
  const toggle = foldToggle(label, area, show, { class: 'more-toggle' });

  function refresh() {
    const filled = all.filter(({ control }) => (typeof control.value === 'string' ? control.value.trim() !== '' : control.value !== null)).length;
    count.textContent = filled > 0 ? `적은 것 ${filled}개` : '';
  }

  function show(shown) {
    area.hidden = !shown;
    toggle.setAttribute('aria-expanded', String(shown));
    refresh();
    if (!shown) onHide();
  }

  refresh();
  return { element: h('div', { class: 'more' }, toggle, area), refresh };
}
