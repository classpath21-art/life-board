// 일정 목록 화면: 확인 필요, 예정·복용 중, 완료 이력과 종류별 보기, 이름 검색.

import { todayLocal } from '../rules/dates.js';
import { filterItems, hasLife } from '../rules/lists.js';
import { listCard } from './card.js';
import { button, h } from './dom.js';
import { createFoldState, foldDetails, foldHead, foldText } from './fold.js';
import { TYPE_LABEL } from './format.js';
import { icon } from './icon.js';
import { KIND_ORDER, kindBadge, kindIcon } from './kind.js';
import { scopeChoices } from './life.js';
import { storageProblem } from './problem.js';
import { refreshToday } from './heading.js';
import { scheduleHeader } from './schedule-tabs.js';

const SHOWN = 5; // 완료 이력은 쌓이기만 하므로 종류마다 최근 것만 먼저 보여준다.
const KIND_TITLE = { visit: '병원 방문', medicine: '약', payment: '납부', life: '생활' };
const CARE = KIND_ORDER.filter((type) => type !== 'life');

export function createList({ load, foldMemory, actions }) {
  const filter = { state: 'active', type: 'all', query: '' };
  // 생활 일정이 있으면 모두, 병원·약·납부, 생활부터 고르고, 종류 하나는 병원·약·납부 안에서 고른다.
  let scope = 'all';
  let canPick = false;
  const typeNow = () => (!canPick ? filter.type : scope === 'care' && filter.type !== 'all' ? filter.type : scope);
  // 처음에는 모두 펼쳐 둔다. 처음 보는 목록에서 접은 것만 기억하고, 찾거나 고른 결과는 숨지 않게 늘 펼쳐서 보여준다.
  const mainFolds = foldMemory.state('list', true);
  const foundFolds = createFoldState(true);
  const isMain = () => filter.state === 'active' && typeNow() === 'all' && filter.query.trim() === '';

  // 하나만 고르는 버튼 묶음. 고른 값은 filter에 둔다. 글자는 결과에 따라 바꿀 수 있게 버튼을 함께 돌려준다.
  function choices(label, key, options) {
    const buttons = options.map(([value, text]) => button(text, () => {
      filter[key] = value;
      foundFolds.reset();
      mark();
      refresh();
    }));
    const mark = () => buttons.forEach((element, index) => {
      element.setAttribute('aria-pressed', String(options[index][0] === filter[key]));
    });
    mark();
    return { element: h('div', { class: 'choices', role: 'group', 'aria-label': label }, buttons), buttons, pick(value) { filter[key] = value; mark(); } };
  }

  const states = [['check', '확인 필요'], ['active', '예정/복용 중'], ['done', '완료 이력']];
  const stateChoices = choices('상태', 'state', states);
  const typeChoices = choices('종류', 'type', [['all', '모두'], ...CARE.map((type) => [type, [kindIcon(type), h('span', {}, TYPE_LABEL[type])]])]);

  const scopeArea = h('div');
  const pickScope = (value) => { scope = value; foundFolds.reset(); refresh(); };

  // 검색 중에 다시 그려도 입력칸은 그대로 두도록 결과만 바꾼다.
  const results = h('div', { class: 'results' });
  const search = h('input', {
    id: 'search', type: 'search', autocomplete: 'off', placeholder: '일정에서 찾기', 'aria-label': '일정에서 이름, 병원, 납부 기관으로 찾기',
    oninput: () => { filter.query = search.value; foundFolds.reset(); refresh(); },
  });
  const element = h('div', { class: 'narrow' },
    scheduleHeader('list', actions),
    stateChoices.element,
    scopeArea,
    typeChoices.element,
    h('div', { class: 'find-box' }, icon('search'), search),
    results);

  const main = { folds: mainFolds, all: mainFolds.allButton(results) };
  const found = { folds: foundFolds, all: foundFolds.allButton(results) };

  function refresh() {
    refreshToday(element);
    const result = load();
    if (!result.ok) {
      results.replaceChildren(storageProblem(result, actions));
      return;
    }
    const today = todayLocal();
    canPick = hasLife(result.data.items);
    scopeArea.replaceChildren(...(canPick ? [scopeChoices(scope, pickScope)] : []));
    typeChoices.element.hidden = canPick && scope !== 'care';
    const find = (state) => filterItems(result.data, { ...filter, type: typeNow(), state }, today);
    // 다른 상태에 일정이 있는지 알 수 있게, 고른 종류와 검색어에 맞는 건수를 버튼에 보여준다.
    states.forEach(([state, text], index) => {
      const name = state === 'active' && typeNow() === 'life' ? '예정' : text; // 복용 중은 약의 말이다.
      stateChoices.buttons[index].textContent = state === 'done' ? name : `${name} ${find(state).length}`;
    });
    const items = find(filter.state);
    const isFound = filter.query.trim() !== '';
    const cards = (members) => h('ul', { class: 'cards fold-box' }, members.map((item) => listCard(item, result.data, today, actions, { isFound })));
    // 찾은 결과는 숨지 않게 모두 보여준다.
    const content = (members) => {
      if (filter.state !== 'done' || isFound || members.length <= SHOWN) return cards(members);
      return [cards(members.slice(0, SHOWN)), h('div', { class: 'older-list' }, foldDetails(`그 앞의 ${members.length - SHOWN}건`, cards(members.slice(SHOWN))))];
    };
    const { folds, all } = isMain() ? main : found;
    results.replaceChildren(...[
      foldHead(h('p', { class: 'result-count', role: 'status' }, `${items.length}건`), all),
      items.length > 0
        ? h('div', { class: 'sheet' }, KIND_ORDER.map((type) => [type, items.filter((item) => item.type === type)])
          .filter(([, members]) => members.length > 0)
          .map(([type, members]) => folds.fold(type, [kindBadge(type), foldText(KIND_TITLE[type], null, `${members.length}건`)],
            content(members), { level: 'h2', className: `kind-${type}` })))
        : h('p', { class: 'none' }, isFound ? '찾는 일정이 없습니다.' : '일정이 없습니다.'),
    ].flat());
    all.update();
  }

  return {
    element, refresh,
    /** 모든 종류와 상태에서 찾는다. 예정에 없고 완료 이력에 있으면 그것을 보여준다. */
    find(query) {
      search.value = query;
      filter.query = query;
      typeChoices.pick('all');
      scope = 'all';
      const { ok, data } = load();
      const today = todayLocal();
      stateChoices.pick(ok ? ['active', 'check', 'done'].find((state) => filterItems(data, { type: 'all', query, state }, today).length > 0) ?? 'active' : 'active');
    },
  };
}
