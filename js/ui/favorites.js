// 자주 쓰는 것을 고르는 화면. 고른 것은 전체 화면의 위쪽에 놓인다. 뺀 것도 전체의 묶음이나 그것이 속한 화면에 그대로 있다.

import { DEFAULT_FAVORITES, FAVORITES, isDefaultFavorites, toggleFavorite } from '../rules/favorites.js';
import { button, h } from './dom.js';
import { iconBadge } from './icon.js';
import { page } from './settings-pages.js';
import { showToast } from './toast.js';

/** 이름마다의 그림, 색, 글자. 전체의 묶음에 있는 줄과 같다. */
export const FAVORITE_ITEMS = {
  medicines: ['pill', 'medicine', '약 관리'],
  clinics: ['hospital', 'visit', '병원 관리'],
  doses: ['calendar', 'bedtime', '복용 기록'],
  backup: ['save', 'medicine', '백업과 복원'],
  hospital: ['hospital', 'visit', '병원에서 보여 주기'],
  measures: ['heart', 'visit', '혈압·혈당·검사'],
  payees: ['card', 'payment', '납부 대상 관리'],
  meter: ['card', 'payment', '가스비와 지침'],
  notes: ['note', 'evening', '일기·아이디어·나들이'],
  claims: ['card', 'payment', '실손보험 청구'],
  pensionList: ['bank', 'pension', '연금 관리'],
  calories: ['food', 'noon', '칼로리·당 찾기'],
  help: ['help', 'morning', '사용 방법'],
};

export const favoritesLabel = (names) => (names.length > 0 ? `${names.length}개 고름` : '고르지 않음');

export function createFavoritesPage({ loadFavorites, actions }) {
  const rows = FAVORITES.map((name) => {
    const [picture, tone, label] = FAVORITE_ITEMS[name];
    const place = h('span', { class: 'question-box' });
    const element = h('button', { type: 'button', class: 'favorite', role: 'checkbox', onclick: () => {
      const picked = toggleFavorite(loadFavorites(), name);
      if (picked.ok) save(picked.names);
      else showToast(picked.error.message);
    } }, iconBadge(picture, tone), h('strong', {}, label), place);
    return { name, label, place, element };
  });
  const state = h('p', { class: 'hint' }, '지금이 처음 모습입니다.');
  const reset = button('처음 모습으로 되돌리기', () => {
    const before = loadFavorites();
    if (save(DEFAULT_FAVORITES)) showToast('처음 모습으로 되돌렸습니다.', { onUndo: () => { if (save(before)) showToast('고른 것으로 다시 바꿨습니다.'); } });
  }, { class: 'letters-reset' });

  function save(names) {
    const result = actions.changeFavorites(names);
    if (!result.ok) showToast(result.error.message, { isError: true });
    refresh();
    return result.ok;
  }

  function refresh() {
    const names = loadFavorites();
    for (const { name, label, place, element } of rows) {
      const index = names.indexOf(name);
      element.setAttribute('aria-checked', String(index >= 0));
      element.setAttribute('aria-label', index >= 0 ? `${label}, ${index + 1}번째` : label);
      place.textContent = index >= 0 ? String(index + 1) : '';
    }
    const isFirst = isDefaultFavorites(names);
    reset.disabled = isFirst;
    state.hidden = !isFirst;
  }

  return {
    element: page(['star', 'medicine'], '자주 쓰는 것', actions,
      h('p', { class: 'hint' }, '전체 화면의 위쪽에 둘 것을 네 개까지 고릅니다. 고른 차례대로 놓이고, 다시 누르면 빠집니다.'),
      h('div', { class: 'sheet' }, rows.map(({ element }) => element)),
      h('div', {}, reset, state),
      h('p', { class: 'hint' }, '빼도 기능은 없어지지 않습니다. 병원에서 보여 주기는 약 관리에, 실손보험 청구는 지출의 의료비에, 나머지는 전체의 아래 묶음에 있습니다. 이 휴대폰에만 저장되고 백업 파일에는 들어가지 않습니다.')),
    refresh,
  };
}
