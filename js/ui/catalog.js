// 병원, 약, 납부 대상 관리 화면의 공통 틀: 목록과 추가·수정.

import { todayLocal } from '../rules/dates.js';
import { particle } from '../rules/words.js';
import { button, h } from './dom.js';
import { storageProblem } from './problem.js';

/**
 * list는 저장 데이터의 목록 이름, card(entry, items, today, actions)는 카드의 내용, onAdd는 새로 추가하는 화면 열기다.
 * 묶어서 보여줄 목록은 card 대신 render(data, today)로 전체를 그린다. links는 추가 버튼 옆의 [글자, 동작]이다.
 */
export function createCatalogList({ load, actions, list, label, card, render = null, onAdd, links = [['설정으로', actions.settings]] }) {
  const results = h('div');
  const element = h('div', { class: 'narrow' },
    h('header', { class: 'page-head' }, h('h1', { tabindex: '-1' }, `${label} 관리`)),
    h('div', { class: 'form-actions' },
      button(`새 ${label} 추가`, onAdd, { class: 'primary' }),
      links.map(([text, onclick]) => button(text, onclick))),
    results);

  function refresh() {
    const result = load();
    if (!result.ok) {
      results.replaceChildren(storageProblem(result, actions));
      return;
    }
    if (result.data[list].length === 0) {
      results.replaceChildren(h('p', { class: 'none' }, `등록한 ${particle(label, '이', '가')} 없습니다.`));
      return;
    }
    const today = todayLocal();
    if (render) {
      results.replaceChildren(...render(result.data, today).filter(Boolean));
      return;
    }
    const entries = result.data[list].toSorted((a, b) => a.name.localeCompare(b.name, 'ko'));
    results.replaceChildren(h('ul', { class: 'entries' },
      entries.map((entry) => h('li', { class: 'panel' }, card(entry, result.data.items, today, actions)))));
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
