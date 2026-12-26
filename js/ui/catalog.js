// 병원 관리와 약 관리 화면의 공통 틀: 목록과 추가·수정.

import { todayLocal } from '../rules/dates.js';
import { button, h } from './dom.js';
import { storageProblem } from './problem.js';

/** list는 저장 데이터의 목록 이름, card(entry, items, today, actions)는 카드의 내용, onAdd는 새로 추가하는 화면 열기다. */
export function createCatalogList({ load, actions, list, label, card, onAdd }) {
  const results = h('div');
  const element = h('div', { class: 'narrow' },
    h('header', { class: 'page-head' }, h('h1', { tabindex: '-1' }, `${label} 관리`)),
    h('div', { class: 'form-actions' },
      button(`새 ${label} 추가`, onAdd, { class: 'primary' }),
      button('설정으로', actions.settings)),
    results);

  function refresh() {
    const result = load();
    if (!result.ok) {
      results.replaceChildren(storageProblem(result, actions));
      return;
    }
    const entries = result.data[list].toSorted((a, b) => a.name.localeCompare(b.name, 'ko'));
    const today = todayLocal();
    results.replaceChildren(entries.length > 0
      ? h('ul', { class: 'entries' }, entries.map((entry) => h('li', { class: 'panel' }, card(entry, result.data.items, today, actions))))
      : h('p', { class: 'none' }, `등록한 ${label}이 없습니다.`));
  }

  return { element, refresh };
}

/** createEntry(options)는 입력 폼을 만든다. options.previous가 있으면 수정이다. */
export function createCatalogScreen(label, createEntry, options) {
  return {
    element: h('div', { class: 'narrow' },
      h('header', { class: 'page-head' }, h('h1', { tabindex: '-1' }, options.previous ? `${label} 수정` : `새 ${label} 추가`)),
      createEntry(options)),
  };
}
