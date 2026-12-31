// 병원, 약, 납부 대상 관리 화면의 공통 틀: 목록과 추가·수정.

import { todayLocal } from '../rules/dates.js';
import { particle } from '../rules/words.js';
import { button, h } from './dom.js';
import { createFoldState, foldHead, foldLine, foldText } from './fold.js';
import { backTo, pageHead } from './heading.js';
import { storageProblem } from './problem.js';
import { goTo } from './row.js';

// 목록마다 제목 앞의 그림. 전체 화면의 줄과 같다.
const BADGES = { clinics: ['hospital', 'visit'], medicines: ['pill', 'medicine'], payees: ['card', 'payment'], payKinds: ['card', 'payment'], pensions: ['bank', 'pension'], lifeKinds: ['calendar', 'life'], allergies: ['info', 'danger'] };

/**
 * list는 저장 데이터의 목록 이름, onAdd는 새로 추가하는 화면 열기다. back은 나가는 곳, links는 추가 버튼 아래에서 여는 다른 화면이며 모두 [이름, 동작]이다.
 * card(entry, data, today, actions)는 접힌 줄의 { badge, line, mark(이름 옆의 표시) }와 펼쳤을 때의 body를 돌려준다. 접힌 줄에는 가장 자주 보는 것 하나만 쓴다.
 * top(data)은 목록 위에 두는 것이고, 등록한 것이 없어도 나온다.
 * 묶어서 보여줄 목록은 render(data, today, sheet)로 전체를 그린다. sheet(entries, level)는 접는 줄을 담은 카드를 만든다.
 */
export function createCatalogList({ load, actions, list, label, card = null, render = null, top = null, onAdd, back = ['전체', actions.settings], links = [] }) {
  const results = h('div');
  const folds = createFoldState();
  const { fold } = folds;
  const all = folds.allButton(results);
  const element = h('div', { class: 'narrow' },
    backTo(...back),
    pageHead(BADGES[list], `${label} 관리`),
    h('div', { class: 'form-actions' },
      button(`새 ${label} 추가`, onAdd, { class: 'primary' })),
    links.length > 0 ? h('div', { class: 'go-links' }, links.map((link) => goTo(...link))) : null,
    results);

  function refresh() {
    const result = load();
    if (!result.ok) {
      results.replaceChildren(storageProblem(result, actions));
      return;
    }
    const above = top ? [top(result.data)] : [];
    if (result.data[list].length === 0) {
      results.replaceChildren(...above, h('p', { class: 'none' }, `등록한 ${particle(label, '이', '가')} 없습니다.`));
      return;
    }
    const today = todayLocal();
    const sheet = (entries, level = 'h2') => h('div', { class: 'sheet' },
      entries.toSorted((a, b) => a.name.localeCompare(b.name, 'ko')).map((entry) => {
        const { badge, line, body, mark = null } = card(entry, result.data, today, actions);
        return fold(entry.id, [badge, foldText(mark ? [entry.name, ' ', mark] : entry.name, foldLine(line))], h('div', { class: 'fold-box entry-box' }, body), { level });
      }));
    const count = foldHead(h('p', { class: 'result-count' }, `${result.data[list].length}개`), all);
    results.replaceChildren(...above, count, ...(render ? render(result.data, today, sheet).filter(Boolean) : [sheet(result.data[list])]));
    all.update();
    count.hidden = all.element.hidden; // 묶음이 적으면 줄도 두지 않는다.
  }

  return { element, refresh };
}

/** createEntry(options)는 입력 폼을 만든다. backName은 나가면 돌아갈 화면의 이름이다. options.previous가 있으면 수정이다. */
export function createCatalogScreen(list, label, createEntry, { onCancel, backName = `${label} 관리`, ...options }) {
  return {
    element: h('div', { class: 'narrow' },
      backTo(backName, onCancel),
      pageHead(BADGES[list], options.previous ? `${label} 수정` : `새 ${label} 추가`),
      createEntry(options)),
  };
}
