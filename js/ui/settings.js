// 설정 화면. 지금은 저장 상태만 보여준다.

import { h } from './dom.js';
import { storageProblem } from './problem.js';

export function createSettings({ load, actions }) {
  const status = h('div');
  const element = h('div', { class: 'narrow' },
    h('header', { class: 'page-head' }, h('h1', { tabindex: '-1' }, '설정')), status);

  function refresh() {
    const result = load();
    status.replaceChildren(result.ok
      ? h('section', { class: 'panel' },
        h('h2', {}, '저장 상태'),
        h('p', {}, `정상 · 일정 ${result.data.items.length}건`),
        h('p', {}, '일정은 이 기기의 이 브라우저에만 저장됩니다. 브라우저 데이터를 지우면 일정도 지워집니다.'))
      : storageProblem(result, actions));
  }

  return { element, refresh };
}
