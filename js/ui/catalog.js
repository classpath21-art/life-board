// 병원, 약, 납부 대상 관리 화면의 공통 틀: 목록과 추가·수정.

import { todayLocal } from '../rules/dates.js';
import { particle } from '../rules/words.js';
import { button, h } from './dom.js';
import { createFoldState, foldLine, foldText } from './fold.js';
import { pageHead } from './heading.js';
import { storageProblem } from './problem.js';

// 목록마다 제목 앞의 그림. 전체 화면의 줄과 같다.
const BADGES = { clinics: ['hospital', 'visit'], medicines: ['pill', 'medicine'], payees: ['card', 'payment'], payKinds: ['card', 'payment'], pensions: ['bank', 'pension'] };

/**
 * list는 저장 데이터의 목록 이름, onAdd는 새로 추가하는 화면 열기다. links는 추가 버튼 옆의 [글자, 동작]이다.
 * card(entry, data, today, actions)는 접힌 줄의 { badge, line }과 펼쳤을 때의 body를 돌려준다. 접힌 줄에는 가장 자주 보는 것 하나만 쓴다.
 * 묶어서 보여줄 목록은 render(data, today, sheet)로 전체를 그린다. sheet(entries, level)는 접는 줄을 담은 카드를 만든다.
 */
export function createCatalogList({ load, actions, list, label, card = null, render = null, onAdd, links = [['전체로', actions.settings]] }) {
  const results = h('div');
  const { fold } = createFoldState();
  const element = h('div', { class: 'narrow' },
    pageHead(BADGES[list], `${label} 관리`),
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
    const sheet = (entries, level = 'h2') => h('div', { class: 'sheet' },
      entries.toSorted((a, b) => a.name.localeCompare(b.name, 'ko')).map((entry) => {
        const { badge, line, body } = card(entry, result.data, today, actions);
        return fold(entry.id, [badge, foldText(entry.name, foldLine(line))], h('div', { class: 'fold-box entry-box' }, body), { level });
      }));
    results.replaceChildren(...(render ? render(result.data, today, sheet).filter(Boolean) : [sheet(result.data[list])]));
  }

  return { element, refresh };
}

/** createEntry(options)는 입력 폼을 만든다. options.previous가 있으면 수정이다. */
export function createCatalogScreen(list, label, createEntry, options) {
  return {
    element: h('div', { class: 'narrow' },
      pageHead(BADGES[list], options.previous ? `${label} 수정` : `새 ${label} 추가`),
      createEntry(options)),
  };
}
