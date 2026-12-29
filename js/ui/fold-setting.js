// 접기와 펼치기 화면: 마지막 모습을 기억할지 고르기, 처음 모습으로 되돌리기.

import { button, h } from './dom.js';
import { page } from './settings-pages.js';

const MODES = [
  [true, '마지막 모습 기억하기', '펼치거나 접은 대로 다음에도 나옵니다'],
  [false, '열 때마다 처음 모습으로', '정해진 모습으로 시작합니다'],
];

export const foldsLabel = ({ remember }) => (remember ? '마지막 모습 기억' : '열 때마다 처음 모습');

export function createFoldsPage({ loadFolds, actions }) {
  const buttons = MODES.map(([remember, label, note]) => button([h('span', { class: 'letter-choice' }, h('span', {}, label), h('small', {}, note))], () => {
    tell(actions.changeFolds(remember), null);
    refresh();
  }));
  const status = h('p', { class: 'hint', role: 'status', hidden: true });
  const error = h('p', { class: 'field-error', role: 'alert', hidden: true });

  // 저장하지 못했으면 까닭을, 했으면 done을 알린다.
  function tell(result, done) {
    status.textContent = result.ok ? done ?? '' : '';
    status.hidden = !status.textContent;
    error.textContent = result.ok ? '' : `확인: ${result.error.message}`;
    error.hidden = result.ok;
  }

  function refresh() {
    const { remember } = loadFolds();
    MODES.forEach(([value], index) => buttons[index].setAttribute('aria-pressed', String(value === remember)));
  }

  return {
    element: page(['folds', 'visit'], '접기와 펼치기', actions,
      h('section', {}, h('h2', { class: 'section-title' }, '앱을 새로 열 때'),
        h('div', { class: 'sheet' }, h('div', { class: 'sheet-body' },
          h('div', { class: 'choices theme-choices letter-faces', role: 'group', 'aria-label': '앱을 새로 열 때' }, buttons)))),
      h('div', {}, error, status, button('처음 모습으로 되돌리기', () => tell(actions.resetFolds(), '모든 묶음을 처음 모습으로 되돌렸습니다.'), { class: 'letters-reset' })),
      h('section', {}, h('h2', { class: 'section-title' }, '기억하는 묶음'), h('div', { class: 'sheet' }, h('div', { class: 'sheet-body' },
        h('p', {}, '현황판의 다가오는 일정과 지출·연금 현황, 일정의 목록, 지출과 연금의 묶음, 전체의 세 묶음입니다. 이 휴대폰에만 남고 백업 파일에는 들어가지 않습니다.')))),
      h('section', {}, h('h2', { class: 'section-title' }, '기억하지 않는 묶음'), h('div', { class: 'sheet' }, h('div', { class: 'sheet-body' },
        h('p', {}, '오늘 먹을 약과 확인할 연금 입금은 놓치지 않게 때가 되면 펼쳐집니다.'),
        h('p', {}, '병원, 약, 납부 대상, 연금 하나하나와 사용 방법의 질문, 버전의 바뀐 내용은 앱을 새로 열면 접혀 있습니다.'))))),
    refresh() {
      status.hidden = true;
      error.hidden = true;
      refresh();
    },
  };
}
