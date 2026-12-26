// 전체 화면: 미완료와 완료 이력, 종류별 보기, 이름 검색.

import { todayLocal } from '../rules/dates.js';
import { filterItems } from '../rules/lists.js';
import { listCard } from './card.js';
import { button, h } from './dom.js';
import { TYPE_LABEL } from './format.js';
import { storageProblem } from './problem.js';

export function createList({ load, actions }) {
  const filter = { completed: false, type: 'all', query: '' };

  // 하나만 고르는 버튼 묶음. 고른 값은 filter에 둔다.
  function choices(label, key, options) {
    const buttons = options.map(([value, text]) => button(text, () => {
      filter[key] = value;
      mark();
      refresh();
    }));
    const mark = () => buttons.forEach((element, index) => {
      element.setAttribute('aria-pressed', String(options[index][0] === filter[key]));
    });
    mark();
    return h('div', { class: 'choices', role: 'group', 'aria-label': label }, buttons);
  }

  // 검색 중에 다시 그려도 입력칸은 그대로 두도록 결과만 바꾼다.
  const results = h('div', { class: 'results' });
  const search = h('input', {
    id: 'search', type: 'search', autocomplete: 'off',
    oninput: () => { filter.query = search.value; refresh(); },
  });
  const element = h('div', { class: 'narrow' },
    h('header', { class: 'page-head' }, h('h1', { tabindex: '-1' }, '전체')),
    choices('완료 여부', 'completed', [[false, '미완료'], [true, '완료 이력']]),
    choices('종류', 'type', [['all', '모두'], ...Object.entries(TYPE_LABEL)]),
    h('div', { class: 'field' }, h('label', { for: 'search' }, '이름, 병원 검색'), search),
    results);

  function refresh() {
    const result = load();
    if (!result.ok) {
      results.replaceChildren(storageProblem(result, actions));
      return;
    }
    const today = todayLocal();
    const { clinics } = result.data;
    const items = filterItems(result.data.items, clinics, filter);
    results.replaceChildren(
      h('p', { class: 'result-count', role: 'status' }, `${items.length}건`),
      items.length > 0
        ? h('ul', { class: 'cards' }, items.map((item) => listCard(item, clinics, today, actions)))
        : h('p', { class: 'none' }, filter.query.trim() ? '찾는 일정이 없습니다.' : '일정이 없습니다.'));
  }

  return { element, refresh };
}
