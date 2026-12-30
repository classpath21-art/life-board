// 오늘 복용의 해 그림 화면: 햇살을 약 하나에 하나씩 그릴지, 가득 그릴지 고르기.

import { SUN_STYLES } from '../rules/rays.js';
import { button, h } from './dom.js';
import { page } from './settings-pages.js';
import { sunPicture } from './sun.js';

const STYLES = {
  one: ['약 하나에 햇살 하나', '햇살 수가 오늘 먹을 약의 수와 같습니다'],
  full: ['햇살을 가득', '햇살 여덟 개 이상을 약끼리 나눕니다'],
};

export const sunLabel = (style) => STYLES[style][0];

export function createSunPage({ loadSunStyle, actions }) {
  // 두 그림 모두 약 둘 가운데 하나를 기록한 모습이다.
  const buttons = SUN_STYLES.map((style) => button([
    sunPicture([true, false], () => 'yellow', style, { role: null, 'aria-label': null, 'aria-hidden': 'true' }),
    h('span', { class: 'letter-choice' }, h('span', {}, STYLES[style][0]), h('small', {}, STYLES[style][1])),
  ], () => {
    const result = actions.changeSunStyle(style);
    showError(result.ok ? null : result.error.message);
    refresh();
  }));
  const error = h('p', { class: 'field-error', role: 'alert', hidden: true });

  function showError(message) {
    error.textContent = message ? `확인: ${message}` : '';
    error.hidden = !message;
  }

  function refresh() {
    const chosen = loadSunStyle();
    SUN_STYLES.forEach((style, index) => buttons[index].setAttribute('aria-pressed', String(style === chosen)));
  }

  return {
    element: page(['morning', 'noon'], '오늘 복용의 해 그림', actions,
      h('div', { class: 'sheet' }, h('div', { class: 'sheet-body' },
        h('p', { class: 'hint' }, '하루에 먹을 약이 두 개이고 하나를 기록했을 때의 모습입니다.'),
        h('div', { class: 'choices theme-choices letter-faces sun-choices', role: 'group', 'aria-label': '오늘 복용의 해 그림' }, buttons),
        error)),
      h('p', { class: 'hint' }, '어느 쪽을 골라도 약마다의 햇살 색과 복용 기록은 같습니다. 이 휴대폰에만 저장되고 백업 파일에는 들어가지 않습니다.')),
    refresh() {
      showError(null);
      refresh();
    },
  };
}
